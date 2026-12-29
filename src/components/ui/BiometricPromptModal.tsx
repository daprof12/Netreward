import { ModalFrame } from '@/components/ui/Modal';
import { motion, AnimatePresence } from 'framer-motion';
import { Fingerprint, X, CheckCircle2 } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { useSecurityStore } from '@/stores/useSecurityStore';
import { checkBiometrics } from '@/lib/biometrics';

interface BiometricPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  description?: string;
}

export default function BiometricPromptModal({ isOpen, onClose, onSuccess, title = 'Authentication Required', description = 'Verify your biometric identity to proceed' }: BiometricPromptModalProps) {
  const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'failed'>('idle');
  const done = useRef(onSuccess);
  done.current = onSuccess;

  const scan = async (isCurrent: () => boolean) => {
    setStatus('scanning');
    const ok = await checkBiometrics(useSecurityStore.getState().biometricKeyId);
    if (!isCurrent()) return;
    if (!ok) { setStatus('failed'); return; }
    setStatus('success');
    setTimeout(() => { if (isCurrent()) done.current(); }, 700);
  };

  const current = useRef(0);
  const start = () => { const n = ++current.current; void scan(() => current.current === n); };

  useEffect(() => {
    if (isOpen) start();
    return () => { current.current++; setStatus('idle'); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <ModalFrame onClose={onClose} busy={status === 'success'} backdropCloses={false} className="w-full max-w-sm glass bg-bg-primary rounded-t-[2.5rem] sm:rounded-[2.5rem] border-t sm:border border-glass-border overflow-x-hidden overflow-y-auto shadow-2xl max-h-[92dvh]">
            <div className="p-8 flex flex-col items-center text-center">
              <div className="w-full flex justify-end mb-2">
                <button aria-label="Close" 
                  onClick={onClose}
                  className="p-2 hover:bg-glass-bg rounded-full transition-colors text-text-secondary"
                  disabled={status === 'success'}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="relative mb-8 mt-4">
                {/* Scanner line effect */}
                {status === 'scanning' && (
                  <motion.div
                    animate={{ y: [0, 64, 0] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                    className="absolute top-0 left-[-10px] right-[-10px] h-[2px] bg-accent-primary shadow-[0_0_8px_var(--accent-primary)] z-10"
                  />
                )}
                
                <div className={`w-20 h-20 rounded-full flex items-center justify-center transition-colors duration-500 ${status === 'success' ? 'bg-green-500/20 text-green-500' : 'bg-accent-primary/10 text-accent-primary'}`}>
                  <AnimatePresence mode="wait">
                    {status === 'success' ? (
                      <motion.div
                        key="success"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="text-green-500"
                      >
                        <CheckCircle2 size={40} />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="fingerprint"
                        animate={status === 'scanning' ? { scale: [1, 1.05, 1], opacity: [0.7, 1, 0.7] } : {}}
                        transition={{ duration: 1.5, repeat: Infinity }}
                      >
                        <Fingerprint size={48} strokeWidth={1.5} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <h2 className="text-xl font-bold text-text-primary mb-2">
                {status === 'success' ? 'Verified!' : status === 'failed' ? 'Not recognized' : title}
              </h2>
              <p className={`text-sm mb-6 ${status === 'success' ? 'text-green-500' : 'text-text-secondary'}`}>
                {status === 'success' ? 'Identity confirmed' : status === 'failed' ? 'Nothing was confirmed. Try again, or close this and use your PIN.' : description}
              </p>
              
              {status === 'failed' && (
                <button onClick={start} className="w-full py-3 bg-accent-primary text-primary-foreground font-bold rounded-2xl">Try again</button>
              )}
            </div>
          </ModalFrame>
      )}
    </AnimatePresence>
  );
}
