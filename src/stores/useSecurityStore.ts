import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { checkBiometrics } from '@/lib/biometrics';

export const MAX_TRIES = 10; // after this many wrong PINs in a row the person is signed out
export const FREE_TRIES = 5; // from this many on, each wrong PIN means a wait
const WAIT_MS = 30_000;
const NAME = 'netreward-security-storage';

interface SecurityState {
  biometricsEnabled: boolean;
  isBiometricSetup: boolean;
  biometricKeyId: string | null;
  hasPin: boolean;
  pinSalt: string | null;
  pinHash: string | null;
  fails: number;
  waitUntil: number;
  isLocked: boolean;
  setBiometricsEnabled: (enabled: boolean) => void;
  setBiometricKey: (keyId: string) => void;
  setPin: (pin: string) => Promise<void>;
  /** Counts wrong tries, in every open tab together. Does not unlock the app by itself. */
  checkPin: (pin: string) => Promise<boolean>;
  setIsLocked: (locked: boolean) => void;
  unlockWithBiometrics: () => Promise<boolean>;
  /** Removes the PIN and the fingerprint. Ask for the PIN first, unless the person is being signed out. */
  clear: () => void;
}

const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b as ArrayBuffer), (x) => x.toString(16).padStart(2, '0')).join('');

// Four digits can be guessed from any hash by someone who can read this browser's storage. The slow hash makes that harder and keeps the
// PIN itself (which people reuse) off the disk. What really protects money is the server: it checks the signed-in account on every payment.
const hashPin = async (pin: string, salt: string) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 310_000 }, key, 256));
};

const empty = { hasPin: false, pinSalt: null, pinHash: null, fails: 0, waitUntil: 0 };
let checking = false;

export const useSecurityStore = create<SecurityState>()(
  persist(
    (set, get) => ({
      biometricsEnabled: false,
      isBiometricSetup: false,
      biometricKeyId: null,
      ...empty,
      isLocked: false,
      setBiometricsEnabled: (enabled) => set({ biometricsEnabled: enabled }),
      setBiometricKey: (keyId) => set({ biometricKeyId: keyId, isBiometricSetup: true, biometricsEnabled: true }),
      setPin: async (pin) => {
        if (!/^\d{4}$/.test(pin)) throw new Error('The PIN must be 4 digits');
        const pinSalt = hex(crypto.getRandomValues(new Uint8Array(16)));
        set({ pinSalt, pinHash: await hashPin(pin, pinSalt), hasPin: true, fails: 0, waitUntil: 0 });
      },
      checkPin: async (pin) => {
        if (checking) return false;
        checking = true;
        try {
          await useSecurityStore.persist.rehydrate(); // wrong tries made in another tab count too
          const { pinHash, pinSalt, waitUntil } = get();
          if (!pinHash || !pinSalt || get().fails >= MAX_TRIES || Date.now() < waitUntil) return false;
          // Counted before the check, so closing the page halfway doesn't give a free try.
          const fails = get().fails + 1;
          set({ fails, waitUntil: fails >= FREE_TRIES ? Date.now() + WAIT_MS : 0 });
          const right = (await hashPin(pin, pinSalt)) === pinHash;
          if (right) set({ fails: 0, waitUntil: 0 });
          return right;
        } finally {
          checking = false;
        }
      },
      setIsLocked: (locked) => set({ isLocked: locked }),
      unlockWithBiometrics: async () => {
        const { biometricsEnabled, biometricKeyId } = get();
        if (!biometricsEnabled || !(await checkBiometrics(biometricKeyId))) return false;
        set({ isLocked: false, fails: 0, waitUntil: 0 });
        return true;
      },
      clear: () => set({ ...empty, biometricsEnabled: false, isBiometricSetup: false, biometricKeyId: null, isLocked: false }),
    }),
    {
      name: NAME,
      merge: (saved, current) => {
        const s = { ...current, ...(saved as Partial<SecurityState>) } as SecurityState & { pin?: string };
        delete s.pin;
        s.hasPin = !!s.pinHash;
        // If the clock was set back, don't make the person wait longer than the normal time.
        if (s.waitUntil > Date.now() + WAIT_MS) s.waitUntil = Date.now() + WAIT_MS;
        // Earlier versions only pretended to check a fingerprint, so there is no key: it has to be set up again.
        return s.biometricKeyId ? s : { ...s, biometricsEnabled: false, isBiometricSetup: false };
      },
      partialize: ({ biometricsEnabled, isBiometricSetup, biometricKeyId, pinSalt, pinHash, fails, waitUntil }) =>
        ({ biometricsEnabled, isBiometricSetup, biometricKeyId, pinSalt, pinHash, fails, waitUntil }),
    }
  )
);

// Keep open tabs the same. Otherwise a tab with old data could write back an old PIN or a lower number of wrong tries.
window.addEventListener('storage', (e) => { if (e.key === NAME) void useSecurityStore.persist.rehydrate(); });

/** Earlier versions kept the PIN as plain text. Call this before the app is shown: it hashes that PIN and removes the text. */
export async function upgradeOldPin() {
  try {
    const old = JSON.parse(localStorage.getItem(NAME) ?? 'null')?.state?.pin;
    if (typeof old !== 'string') return;
    if (/^\d{4}$/.test(old)) await useSecurityStore.getState().setPin(old);
    else useSecurityStore.setState({ hasPin: false }); // saving also drops the old text
  } catch { /* storage is blocked: there is nothing to upgrade */ }
}
