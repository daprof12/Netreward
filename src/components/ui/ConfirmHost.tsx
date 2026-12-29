import { useId, useState, type FormEvent } from 'react';
import Modal from '@/components/ui/Modal';
import PinEntryModal from '@/components/ui/PinEntryModal';
import { useIdentityStore } from '@/lib/identity';
import { useConfirmStore, type ConfirmOptions } from '@/lib/confirm';

function Question({ q }: { q: ConfirmOptions & { answer: (v: string | null) => void } }) {
  const [text, setText] = useState(q.input?.value ?? '');
  const [typed, setTyped] = useState('');
  const id = useId();
  const ready = (!q.input?.required || text.trim() !== '') && (!q.typeToConfirm || typed.trim() === q.typeToConfirm);
  const submit = (e: FormEvent) => { e.preventDefault(); if (ready) q.answer(text.trim()); };
  const field = 'w-full mt-1.5 bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-base text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary';

  return (
    <form onSubmit={submit} className="space-y-4">
      {q.message && <p className="text-sm text-text-secondary whitespace-pre-line leading-relaxed">{q.message}</p>}
      {q.details && (
        <dl className="bg-bg-secondary rounded-xl px-4 py-3 space-y-2 text-sm">
          {q.details.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4"><dt className="text-text-secondary">{k}</dt><dd className="font-semibold text-right break-all">{v}</dd></div>
          ))}
        </dl>
      )}
      {q.input && (
        <label htmlFor={`${id}i`} className="block text-sm font-medium">{q.input.label}
          <input id={`${id}i`} data-autofocus type={q.input.type ?? 'text'} step="any" className={field} value={text} placeholder={q.input.placeholder} onChange={(e) => setText(e.target.value)} />
        </label>
      )}
      {q.typeToConfirm && (
        <label htmlFor={`${id}t`} className="block text-sm font-medium">Type <strong>{q.typeToConfirm}</strong> to go on
          <input id={`${id}t`} data-autofocus autoComplete="off" className={field} value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
      )}
      <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
        <button type="button" data-autofocus={q.input || q.typeToConfirm ? undefined : true} onClick={() => q.answer(null)} className="btn btn-secondary flex-1">{q.cancelLabel ?? 'Cancel'}</button>
        <button type="submit" disabled={!ready} className={`btn flex-1 ${q.danger ? 'btn-danger' : 'btn-primary'}`}>{q.confirmLabel ?? 'Confirm'}</button>
      </div>
    </form>
  );
}

/** Shows the questions asked with confirmAction() and askText(). There is one of these, in App. */
export default function ConfirmHost() {
  const request = useConfirmStore((s) => s.request);
  const identity = useIdentityStore((s) => s.request);
  const [last, setLast] = useState(request);
  if (request && request !== last) setLast(request); // keeps the text while the dialog moves away
  return (<>
    <PinEntryModal isOpen={!!identity} title={identity?.title} onClose={() => identity?.answer(false)} onSuccess={() => identity?.answer(true)} />
    <Modal isOpen={!!request} onClose={() => request?.answer(null)} title={last?.title ?? ''}>
      {last && <Question key={last.id} q={last} />}
    </Modal>
  </>);
}
