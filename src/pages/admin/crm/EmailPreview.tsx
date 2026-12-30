import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { act, server, type Purpose } from './lib';
import { Button } from '@/components/ui/Button';

interface Mail { subject: string; html: string }
/** The finished email with our logo, filled in for an example contact. The server makes it, so it is exactly what goes out. */
export function EmailPreview({ subject, body, postId, purpose, start = false }: { subject: string; body: string; postId?: string; purpose?: Purpose; start?: boolean }) {
  const [open, setOpen] = useState(start), [mail, setMail] = useState<Mail | null>(null), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open || !body.trim()) return;
    let here = true;
    const wait = setTimeout(() => server<Mail>('crm-worker', { action: 'preview', subject, body, post_id: postId, purpose }).then((m) => { if (here) { setMail(m); setProblem(''); } }, (e) => { if (here) setProblem((e as Error).message); }), 500);
    return () => { here = false; clearTimeout(wait); };
  }, [open, subject, body, postId, purpose]);
  // The app shows its own copy of the logo, so the preview is also right before the domain works.
  const html = mail?.html.replace(/https?:\/\/[^"]+(\/icons\/icon-192\.png)/, (all, file) => (location.protocol.startsWith('http') ? location.origin + file : all));
  return <details className="rounded-2xl border border-glass-border p-4" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary className="font-bold cursor-pointer min-h-6">How it looks</summary>
    {!body.trim() ? <p className="text-sm text-text-secondary mt-3">Write a message first.</p> : problem ? <p role="alert" className="text-sm text-red-600 dark:text-red-400 mt-3">{problem}</p> : !mail ? <p className="text-sm text-text-secondary mt-3">Loading…</p> : <>
      <p className="text-sm mt-3 break-words"><span className="text-text-secondary">Subject:</span> <b>{mail.subject}</b></p>
      <iframe title="How the email looks" sandbox="" srcDoc={html} className="w-full h-[520px] mt-3 rounded-xl border border-glass-border bg-white" />
      <Button type="button" variant="secondary" className="mt-3" disabled={busy} onClick={async () => { setBusy(true); await act(() => server('crm-worker', { action: 'test', subject, body, post_id: postId, purpose }).then(() => {}), 'Sent. Look in your own inbox.'); setBusy(false); }}><Send size={16} />Send it to me</Button></>}
  </details>;
}
