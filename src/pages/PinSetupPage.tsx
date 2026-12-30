import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, CheckCircle2, Shield } from 'lucide-react';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { confirmIdentity } from '@/lib/identity';
import { usePageTitle } from '@/hooks/usePageTitle';
import PinPad from '@/components/ui/PinPad';
import { PinCheck } from '@/components/ui/PinEntryModal';
import { Button } from '@/components/ui/Button';

const EASY = /^(\d)\1{3}$|^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)$/;

export default function PinSetupPage() {
  usePageTitle('PIN');
  const navigate = useNavigate();
  const setPin = useSecurityStore((s) => s.setPin);
  const [changing] = useState(() => useSecurityStore.getState().hasPin);
  const [step, setStep] = useState<'current' | 'enter' | 'confirm' | 'success'>(changing ? 'current' : 'enter');
  const [first, setFirst] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const change = async (next: string) => {
    setError('');
    setValue(next);
    if (next.length < 4) return;
    if (step === 'enter') {
      setValue('');
      if (EASY.test(next)) { setError('That PIN is easy to guess. Choose another one.'); return; }
      setFirst(next);
      setStep('confirm');
    } else if (next !== first) {
      setValue(''); setFirst(''); setStep('enter');
      setError('The PINs are not the same. Start again.');
    } else {
      // A new PIN also opens the app, so someone who locks it with only a fingerprint confirms that first.
      if (!changing && !(await confirmIdentity('Set PIN'))) { setValue(''); setFirst(''); setStep('enter'); setError('We could not confirm that it is you. Try again.'); return; }
      try { await setPin(next); setStep('success'); }
      catch { setValue(''); setError('The PIN could not be saved in this browser.'); }
    }
  };

  return (
    <div className="min-h-screen bg-bg-primary flex flex-col">
      <header className="p-4 flex items-center justify-between">
        <button onClick={() => navigate(-1)} aria-label="Back" className="w-11 h-11 flex items-center justify-center rounded-full bg-bg-secondary text-text-primary">
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold">{changing ? 'Change PIN' : 'Set PIN'}</h1>
        <div className="w-11" />
      </header>
      <main className="flex-1 flex flex-col items-center justify-center p-6 pb-28">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.15 }} className="w-full flex flex-col items-center">
            {step === 'current' && (<>
              <h2 className="text-2xl font-bold mb-6">Your current PIN</h2>
              <PinCheck onSuccess={() => setStep('enter')} description="Enter the PIN you use now." />
            </>)}
            {(step === 'enter' || step === 'confirm') && (<>
              <div className="w-14 h-14 rounded-2xl bg-accent-primary/10 flex items-center justify-center text-accent-primary mb-4"><Shield size={28} /></div>
              <h2 className="text-2xl font-bold mb-2">{step === 'enter' ? 'Choose a 4-digit PIN' : 'Enter it once more'}</h2>
              <p role={error ? 'alert' : undefined} className={`text-sm text-center mb-6 min-h-10 ${error ? 'text-red-500 font-medium' : 'text-text-secondary'}`}>
                {error || (step === 'enter' ? 'It opens the app and confirms payments in this browser.' : 'So we know there is no typing mistake.')}
              </p>
              <PinPad value={value} onChange={change} error={!!error && !value} />
            </>)}
            {step === 'success' && (
              <div className="flex flex-col items-center text-center gap-5" role="status">
                <div className="w-20 h-20 rounded-full bg-green-500/10 flex items-center justify-center text-green-500"><CheckCircle2 size={40} /></div>
                <div>
                  <h2 className="text-2xl font-bold">PIN saved</h2>
                  <p className="text-sm text-text-secondary mt-2 max-w-xs">We ask for it when you open the app and when you pay. If you forget it, sign out and sign in again.</p>
                </div>
                <Button onClick={() => navigate(-1)}>Done</Button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
