import { create } from 'zustand';

export interface ConfirmOptions {
  title: string;
  /** What will happen, in plain words. */
  message?: string;
  /** Facts to check before saying yes, such as amount and receiver. */
  details?: [label: string, value: string][];
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red button, for actions that remove something or can't be undone. */
  danger?: boolean;
  /** The person has to type this first. Only for the few actions that would hurt most. */
  typeToConfirm?: string;
  /** Ask for a text, such as a reason. The answer is returned. */
  input?: { label: string; placeholder?: string; required?: boolean; value?: string; type?: string };
}

interface ConfirmStore { request: (ConfirmOptions & { id: number; answer: (v: string | null) => void }) | null }
export const useConfirmStore = create<ConfirmStore>(() => ({ request: null }));
let id = 0;

const ask = (options: ConfirmOptions) => new Promise<string | null>((resolve) => {
  useConfirmStore.getState().request?.answer(null); // a second question replaces the first
  useConfirmStore.setState({ request: { ...options, id: ++id, answer: (v) => { useConfirmStore.setState({ request: null }); resolve(v); } } });
});

/** Use this instead of window.confirm(). */
export const confirmAction = async (options: ConfirmOptions) => (await ask(options)) !== null;
/** Use this instead of window.prompt(). Null when the person cancels. */
export const askText = (options: ConfirmOptions & Required<Pick<ConfirmOptions, 'input'>>) => ask(options);
