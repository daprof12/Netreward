import { cloneElement, useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';

/** The text field, list and large text field of the whole app. The look is `.field` in index.css; className is only for place, width and special text. */
export const Input = ({ className = '', ...rest }: ComponentProps<'input'>) => <input {...rest} className={`field ${className}`} />;
export const Select = ({ className = '', ...rest }: ComponentProps<'select'>) => <select {...rest} className={`field ${className}`} />;
export const Textarea = ({ className = '', ...rest }: ComponentProps<'textarea'>) => <textarea {...rest} className={`field ${className}`} />;

interface Props {
  label: ReactNode;
  help?: ReactNode;
  error?: ReactNode;
  className?: string;
  labelClassName?: string;
  /** One Input, Select or Textarea. */
  children: ReactElement<any>;
}

/** A field with its name above it and the help or error below. Tapping the name goes to the field, and screen readers read all of it. */
export function Field({ label, help, error, className = '', labelClassName = '', children }: Props) {
  const own = useId(), id = children.props.id ?? own, note = error || help;
  return (
    <div className={className}>
      <label htmlFor={id} className={`field-label ${labelClassName}`}>{label}</label>
      {cloneElement(children, { id, 'aria-invalid': error ? true : children.props['aria-invalid'], 'aria-describedby': note ? `${id}-note` : children.props['aria-describedby'] })}
      {note && <p id={`${id}-note`} role={error ? 'alert' : undefined} className={`mt-1.5 text-xs ${error ? 'text-red-700 dark:text-red-400' : 'text-text-secondary'}`}>{note}</p>}
    </div>
  );
}
