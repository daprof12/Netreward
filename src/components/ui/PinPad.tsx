import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Delete } from 'lucide-react';

interface PinPadProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: boolean;
}

/** Four dots and a number pad. Also takes digits and Backspace from a keyboard. */
export default function PinPad({ value, onChange, disabled, error }: PinPadProps) {
  const now = useRef({ value, onChange, disabled });
  now.current = { value, onChange, disabled };

  const press = (key: string) => {
    const { value: v, onChange: change, disabled: off } = now.current;
    if (off) return;
    const next = key === 'Backspace' ? v.slice(0, -1) : v.length < 4 ? v + key : v;
    if (next === v) return;
    now.current.value = next; // two quick presses before the next render both count
    change(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !/^(\d|Backspace)$/.test(e.key)) return;
      e.preventDefault();
      press(e.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex flex-col items-center">
      <motion.div className="flex gap-4 mb-8" animate={error ? { x: [0, -8, 8, -8, 8, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} aria-hidden className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
            error ? 'bg-red-500 border-red-500' : value.length >= i ? 'bg-accent-primary border-accent-primary scale-110' : 'border-text-secondary/40'}`} />
        ))}
        <span className="sr-only" aria-live="polite">{value.length} of 4 digits entered</span>
      </motion.div>
      <div className="grid grid-cols-3 gap-x-8 gap-y-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'Backspace'].map((key) => key === '' ? <span key="gap" /> : (
          <button key={key} type="button" disabled={disabled} onClick={() => press(key)} aria-label={key === 'Backspace' ? 'Delete last digit' : key}
            className="w-16 h-16 flex items-center justify-center text-2xl font-bold rounded-full bg-bg-secondary hover:bg-accent-primary/10 active:scale-90 transition disabled:opacity-30">
            {key === 'Backspace' ? <Delete size={24} /> : key}
          </button>
        ))}
      </div>
    </div>
  );
}
