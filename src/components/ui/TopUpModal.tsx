import { ModalFrame } from '@/components/ui/Modal';
import { AnimatePresence } from 'framer-motion';
import { X, Wallet, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface TopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSkip: () => void;
  title?: string;
  message?: string;
}

export function TopUpModal({ 
  isOpen, 
  onClose, 
  onSkip,
  title = "Fund Your Account",
  message = "Your NRT balance is 0. Top up now to start creating ad campaigns that attract and reward users!"
}: TopUpModalProps) {
  const navigate = useNavigate();

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <ModalFrame onClose={onSkip} position="center" className="relative w-full max-w-md bg-bg-primary rounded-3xl overflow-x-hidden overflow-y-auto shadow-2xl border border-glass-border flex flex-col z-10 max-h-[92dvh]">
          {/* Header */}
          <div className="px-6 py-4 border-b border-glass-border flex justify-between items-center bg-bg-secondary/50">
            <h3 className="font-bold text-lg text-text-primary">{title}</h3>
            <button aria-label="Close" 
              onClick={onSkip}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-bg-secondary hover:bg-glass-bg transition-colors text-text-secondary"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-6 space-y-6 flex flex-col items-center text-center">
            <div className="w-20 h-20 bg-accent-primary/10 rounded-full flex items-center justify-center">
              <Wallet size={40} className="text-accent-primary" />
            </div>

            <p className="text-sm text-text-secondary leading-relaxed">
              {message}
            </p>

            <div className="w-full space-y-3 pt-2">
              <button
                onClick={() => {
                  onClose();
                  navigate('/wallet/deposit/instant');
                }}
                className="w-full flex items-center justify-center gap-2 bg-accent-primary text-primary-foreground font-bold text-sm py-4 rounded-xl shadow-lg shadow-accent-primary/20 active:scale-95 transition-all"
              >
                Top Up Instantly <ArrowRight size={18} />
              </button>
              
              <button
                onClick={onSkip}
                className="w-full py-4 text-sm font-bold text-text-secondary hover:text-text-primary transition-colors"
              >
                Skip for now
              </button>
            </div>
          </div>
        </ModalFrame>
    </AnimatePresence>
  );
}
