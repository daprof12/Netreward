import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertTriangle, XCircle, X } from 'lucide-react';
import { useToastStore } from '@/stores/useToastStore';

const LOOK = {
  success: { color: 'text-green-500', Icon: CheckCircle2 },
  warning: { color: 'text-orange-500', Icon: AlertTriangle },
  danger: { color: 'text-red-500', Icon: XCircle },
  error: { color: 'text-red-500', Icon: XCircle },
} as const;

export default function ToastContainer() {
  const { toasts, removeToast } = useToastStore();
  return (
    <div role="status" aria-live="polite" className="fixed top-[max(1.5rem,env(safe-area-inset-top))] inset-x-0 z-[1000] flex flex-col gap-2 px-4 pointer-events-none items-center">
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => {
          const { color, Icon } = LOOK[toast.type] ?? LOOK.warning;
          return (
            <motion.div key={toast.id} layout
              initial={{ opacity: 0, y: -20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-bg-card text-text-primary border border-glass-border px-4 py-3 rounded-2xl shadow-xl flex items-start gap-3 w-max max-w-[min(100%,26rem)] pointer-events-auto">
              <Icon size={20} className={`${color} shrink-0`} aria-hidden />
              <p className="text-sm font-medium leading-snug break-words min-w-0">{toast.message}</p>
              <button type="button" onClick={() => removeToast(toast.id)} aria-label="Dismiss" className="shrink-0 -m-2 min-w-11 min-h-11 grid place-items-center text-text-secondary hover:text-text-primary rounded-full">
                <X size={16} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
