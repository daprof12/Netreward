import { useEffect, useState } from 'react';
import { Lock, Shield } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import PinPad from '@/components/ui/PinPad';
import { FREE_TRIES, MAX_TRIES, useSecurityStore } from '@/stores/useSecurityStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';

interface PinEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Called only after the PIN was right. */
  onSuccess: () => void;
  title?: string;
  description?: string;
}

const tooManyTries = async () => {
  useToastStore.getState().showToast('Too many wrong PINs. Sign in again and set a new PIN.', 'danger');
  await useAuthStore.getState().signOut();
};

/** Checks a PIN and handles wrong tries. Use it inside a dialog or directly on a page. */
export function PinCheck({ onSuccess, description }: { onSuccess: () => void; description: string }) {
  const { fails, waitUntil, checkPin } = useSecurityStore();
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const wait = Math.ceil((waitUntil - now) / 1000);

  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [waitUntil]);

  // The page was reloaded before the sign out was finished.
  useEffect(() => {
    if (useSecurityStore.getState().fails >= MAX_TRIES) void tooManyTries();
  }, []);

  const change = async (value: string) => {
    setWrong(false);
    setPin(value);
    if (value.length < 4) return;
    setBusy(true);
    const right = await checkPin(value).catch(() => false);
    setBusy(false);
    setPin('');
    if (right) { onSuccess(); return; }
    setWrong(true);
    if (useSecurityStore.getState().fails >= MAX_TRIES) await tooManyTries();
  };

  const left = MAX_TRIES - fails;
  return (
    <div className="flex flex-col items-center text-center">
      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${wait > 0 ? 'bg-orange-500/10 text-orange-500' : 'bg-accent-primary/10 text-accent-primary'}`}>
        {wait > 0 ? <Lock size={28} /> : <Shield size={28} />}
      </div>
      <p role={wrong || wait > 0 ? 'alert' : undefined} className={`text-sm mb-6 min-h-10 ${wrong || wait > 0 ? 'text-red-500 font-medium' : 'text-text-secondary'}`}>
        {wait > 0 ? `Wrong PIN. Wait ${wait} seconds. ${left} ${left === 1 ? 'try' : 'tries'} left before you are signed out.`
          : wrong ? (fails < FREE_TRIES - 1 ? 'Wrong PIN. Try again.' : 'Wrong PIN. The next wrong one means a wait.')
          : busy ? 'Checking…' : description}
      </p>
      <PinPad value={pin} onChange={change} disabled={busy || wait > 0} error={wrong} />
    </div>
  );
}

export default function PinEntryModal({ isOpen, onClose, onSuccess, title = 'Enter PIN', description = 'Enter your 4-digit PIN' }: PinEntryModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <PinCheck onSuccess={onSuccess} description={description} />
    </Modal>
  );
}
