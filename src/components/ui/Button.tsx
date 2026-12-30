import type { ComponentProps, ComponentType } from 'react';
import { Loader2 } from 'lucide-react';

const LOOK = { primary: 'btn-primary', secondary: 'btn-secondary', danger: 'btn-danger' };

interface Props extends ComponentProps<'button'> {
  /** primary: the main step of the page. secondary: everything else. danger: deletes, stops or refuses something. */
  variant?: keyof typeof LOOK;
  /** Something is being saved: shows a turning circle and takes no second click. */
  busy?: boolean;
  icon?: ComponentType<{ size?: number | string; className?: string }>;
}

/** The button of the whole app. The look is `.btn` in index.css; className is only for its place and width. In a form it submits, like any button, unless type="button". */
export function Button({ variant = 'primary', busy, icon: Icon, disabled, className = '', children, ...rest }: Props) {
  return (
    <button {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={`btn ${LOOK[variant]} ${className}`}>
      {busy ? <Loader2 size={16} className="animate-spin shrink-0" /> : Icon && <Icon size={16} className="shrink-0" />}
      {children}
    </button>
  );
}
