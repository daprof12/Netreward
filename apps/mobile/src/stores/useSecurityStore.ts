import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { checkBiometrics } from '@/lib/biometrics';

export const MAX_TRIES = 10; // after this many wrong PINs in a row the person is signed out
const FREE_TRIES = 5; // from this many on, each wrong PIN means a wait
const WAIT_MS = 30_000;
export const LOCK_AFTER_MS = 60_000; // time in the background

const KEY = 'nrt_app_lock';
const OLD_KEY = 'security-storage'; // earlier versions kept the PIN here as plain text
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

interface SavedLock {
  salt: string;
  hash: string;
  biometrics: boolean;
  fails: number;
  waitUntil: number;
}

interface SecurityState {
  /** 'error' means the saved lock could not be read. It is treated as locked. */
  status: 'loading' | 'locked' | 'unlocked' | 'error';
  hasPin: boolean;
  biometricsEnabled: boolean;
  fails: number;
  waitUntil: number;
  load: () => Promise<void>;
  reset: () => void;
  lock: () => void;
  /** Counts wrong tries. Does not unlock the app by itself. */
  checkPin: (pin: string) => Promise<boolean>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  setPin: (pin: string) => Promise<void>;
  setBiometricsEnabled: (enabled: boolean) => Promise<void>;
  /** Removes the PIN and the lock. Ask for the PIN first, unless the person is being signed out. */
  clear: () => Promise<void>;
}

// Never put in the store, so screens can't show or log the hash.
let saved: SavedLock | null = null;
let checking = false;

// Four digits can be guessed quickly from any hash, so what protects it is the phone's secure storage and the limit on tries.
const hashPin = (pin: string, salt: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);

const newLock = async (pin: string, biometrics: boolean): Promise<SavedLock> => {
  const salt = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  return { salt, hash: await hashPin(pin, salt), biometrics, fails: 0, waitUntil: 0 };
};

const save = async (next: SavedLock) => {
  await SecureStore.setItemAsync(KEY, JSON.stringify(next), OPTIONS);
  saved = next;
};

const oldPin = (text: string | null): string | null => {
  try {
    const pin = JSON.parse(text ?? 'null')?.state?.pin;
    return /^\d{4}$/.test(pin) ? pin : null;
  } catch {
    return null;
  }
};

export const useSecurityStore = create<SecurityState>()((set, get) => {
  const publish = () =>
    set({
      hasPin: !!saved,
      biometricsEnabled: !!saved?.biometrics,
      fails: saved?.fails ?? 0,
      waitUntil: saved?.waitUntil ?? 0,
    });

  return {
    status: 'loading',
    hasPin: false,
    biometricsEnabled: false,
    fails: 0,
    waitUntil: 0,

    load: async () => {
      try {
        const text = await SecureStore.getItemAsync(KEY, OPTIONS);
        saved = text ? JSON.parse(text) : null;
        const old = await AsyncStorage.getItem(OLD_KEY);
        if (old !== null) {
          const pin = oldPin(old);
          // Fingerprint starts off: earlier versions switched it on without ever checking one.
          if (!saved && pin) await save(await newLock(pin, false));
          await AsyncStorage.removeItem(OLD_KEY).catch(() => {}); // tried again on the next start
        }
        // If the phone's clock was set back, don't make the person wait longer than the normal time.
        if (saved && saved.waitUntil > Date.now() + WAIT_MS) saved.waitUntil = Date.now() + WAIT_MS;
        publish();
        set({ status: saved ? 'locked' : 'unlocked' });
      } catch {
        set({ status: 'error' });
      }
    },

    reset: () => set({ status: 'loading' }),

    lock: () => {
      if (saved && get().status === 'unlocked') set({ status: 'locked' });
    },

    checkPin: async (pin) => {
      if (!saved || checking || saved.fails >= MAX_TRIES || Date.now() < saved.waitUntil) return false;
      checking = true;
      try {
        // Counted before the check, so closing the app halfway doesn't give a free try.
        const fails = saved.fails + 1;
        await save({ ...saved, fails, waitUntil: fails >= FREE_TRIES ? Date.now() + WAIT_MS : 0 });
        const right = (await hashPin(pin, saved.salt)) === saved.hash;
        if (!saved) return false; // signed out meanwhile
        if (right) await save({ ...saved, fails: 0, waitUntil: 0 });
        return right;
      } finally {
        checking = false;
        publish();
      }
    },

    unlockWithPin: async (pin) => {
      if (!(await get().checkPin(pin))) return false;
      set({ status: 'unlocked' });
      return true;
    },

    unlockWithBiometrics: async () => {
      if (!saved?.biometrics || !(await checkBiometrics('Unlock NetReward')) || !saved?.biometrics) return false;
      if (saved.fails) await save({ ...saved, fails: 0, waitUntil: 0 });
      publish();
      set({ status: 'unlocked' });
      return true;
    },

    setPin: async (pin) => {
      if (!/^\d{4}$/.test(pin)) throw new Error('The PIN must be 4 digits');
      await save(await newLock(pin, !!saved?.biometrics));
      publish();
    },

    setBiometricsEnabled: async (enabled) => {
      if (!saved) throw new Error('Set a PIN first');
      await save({ ...saved, biometrics: enabled });
      publish();
    },

    clear: async () => {
      await SecureStore.deleteItemAsync(KEY, OPTIONS);
      await AsyncStorage.removeItem(OLD_KEY);
      saved = null;
      publish();
      set({ status: 'unlocked' });
    },
  };
});
