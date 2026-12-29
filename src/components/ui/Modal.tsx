import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useIsPresent } from 'framer-motion';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const open: symbol[] = []; // the last one is on top and owns the keyboard

const PLACE = {
  sheet: 'items-end sm:items-center justify-center sm:p-4', // from below on phones, in the middle on larger screens
  bottom: 'items-end justify-center',
  center: 'items-center justify-center p-4',
  side: 'justify-end',
  full: '',
};

interface FrameProps {
  onClose: () => void;
  children: ReactNode;
  /** Look and size of the window. */
  className?: string;
  position?: keyof typeof PLACE;
  /** Name for screen readers, when the first heading does not say what the window is. */
  label?: string;
  /** Adds a close button in the corner, for a window that has none of its own. */
  closeButton?: boolean;
  /** While something is being saved: no closing. */
  busy?: boolean;
  /** False for forms: a click beside the window must not throw away what was typed. */
  backdropCloses?: boolean;
}

/**
 * The frame every pop-up window of the app uses. It is open while it is on the page, so show it with `{open && <ModalFrame>}`,
 * inside AnimatePresence if it should also fade out. It keeps the keyboard inside, closes on Escape, stops the page behind
 * from scrolling, gives the focus back afterwards, and is named after its first heading. Use Modal unless the window needs its own header.
 */
export function ModalFrame({ onClose, children, className = '', position = 'sheet', label, closeButton, busy, backdropCloses = true }: FrameProps) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const present = useIsPresent(); // false while it fades out: the keyboard then belongs to the page again
  const state = useRef({ onClose, busy });
  state.current = { onClose, busy };

  useEffect(() => {
    // The heading can change from step to step.
    const p = panel.current, h = p?.querySelector('h1,h2,h3,h4');
    if (!p) return;
    if (h && !label) { h.id ||= id; p.setAttribute('aria-labelledby', h.id); p.removeAttribute('aria-label'); }
    else { p.removeAttribute('aria-labelledby'); p.setAttribute('aria-label', label ?? 'Window'); }
  });

  useEffect(() => {
    if (!present) return;
    const me = Symbol();
    open.push(me);
    const before = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    const p = panel.current;
    if (p && !p.contains(before)) (p.querySelector<HTMLElement>('[data-autofocus]') ?? p).focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (open[open.length - 1] !== me) return;
      if (e.key === 'Escape' && !state.current.busy) { e.stopPropagation(); state.current.onClose(); }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      const first = items[0], last = items[items.length - 1];
      if (!first) { e.preventDefault(); return; }
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (at === last || !panel.current.contains(at))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      open.splice(open.indexOf(me), 1);
      document.removeEventListener('keydown', onKey);
      if (!open.length) document.body.style.overflow = '';
      before?.focus?.({ preventScroll: true });
    };
  }, [present]);

  const from = position === 'side' ? { x: 48, opacity: 0 } : { y: position === 'full' ? 0 : 48, opacity: 0 };
  return createPortal(
    <motion.div
      className={`fixed inset-0 z-[200] flex bg-black/60 backdrop-blur-sm ${PLACE[position]}`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
      onMouseDown={(e) => { if (e.target === e.currentTarget && backdropCloses && !busy) onClose(); }}
      onClick={(e) => e.stopPropagation()} // a card that opened this must not react to clicks inside it
    >
      <motion.div
        ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-busy={busy}
        initial={from} animate={{ x: 0, y: 0, opacity: 1 }} exit={from}
        transition={{ type: 'spring', damping: 30, stiffness: 340 }}
        className={`relative ${className} outline-none`}
      >
        {children}
        {closeButton && (
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close"
            className="absolute top-2 right-2 z-10 w-11 h-11 flex items-center justify-center rounded-full text-text-secondary hover:bg-bg-secondary disabled:opacity-40">
            <X size={20} />
          </button>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Hide the title from view when the content has its own heading. Screen readers still read it. */
  hideTitle?: boolean;
  /** While something is being saved: no closing. */
  busy?: boolean;
  className?: string;
}

/** The standard window: a title, a close button and your content. */
export default function Modal({ isOpen, onClose, title, children, hideTitle, busy, className = 'sm:max-w-sm' }: ModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <ModalFrame onClose={onClose} busy={busy}
          className={`w-full ${className} max-h-[92dvh] overflow-y-auto bg-bg-card text-text-primary border border-glass-border rounded-t-3xl sm:rounded-3xl shadow-2xl pb-safe`}>
          <div className="flex items-start justify-between gap-3 px-6 pt-5">
            <h2 className={hideTitle ? 'sr-only' : 'text-lg font-bold pt-1.5'}>{title}</h2>
            <button type="button" onClick={onClose} disabled={busy} aria-label="Close"
              className="ml-auto -mr-2 w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-text-secondary hover:bg-bg-secondary disabled:opacity-40">
              <X size={20} />
            </button>
          </div>
          <div className="px-6 pb-6">{children}</div>
        </ModalFrame>
      )}
    </AnimatePresence>
  );
}
