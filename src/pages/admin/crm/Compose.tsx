import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { act, db, inputCls, KINDS, leadName, server, UNFINISHED, unfinished, useLoad, type Lead, type Purpose } from './lib';
import { Chips, Field, Side } from './ui';
import { EmailPreview } from './EmailPreview';
import { Button } from '@/components/ui/Button';

export interface Template { id: string; name: string; channel: string; target_type: string; category: string; subject: string | null; body_plain: string | null; is_active: boolean; }
export const TEMPLATE_COLS = 'id,name,channel,category,target_type,subject,body_plain,is_active';
export const purposeOf = (t: { category?: string }): Purpose => (t.category === 'account' ? 'account' : 'news');
/** News needs a yes from the person. A message about the account goes to every member with a confirmed address, by email only. */
export function PurposeField({ value, onChange }: { value: Purpose; onChange: (p: Purpose) => void }) {
  return <div><p className="text-xs font-bold text-text-secondary mb-1">Kind of message</p><Chips<Purpose> label="Kind of message" value={value} onChange={onChange} options={[['news', 'News and offers'], ['account', 'About their account']]} /><p className="text-xs text-text-secondary">{value === 'news' ? 'Only people who agreed to news get it.' : 'For security, money, support and rules. It goes to members who did not agree to news, so never use it for advertising.'}</p></div>;
}
/** Fills in the subject and text of a ready template. */
export function TemplatePick({ channel, set }: { channel: string; set: (c: { subject: string; body: string; purpose: Purpose }) => void }) {
  const { data: t } = useLoad<Template[]>(() => db.from('crm_message_templates').select(TEMPLATE_COLS).eq('is_active', true).eq('channel', channel).order('name'), [channel]);
  return <Field label="Start from a template"><select className={inputCls} value="" onChange={(e) => { const x = t?.find((k) => k.id === e.target.value); if (x) set({ subject: x.subject ?? '', body: x.body_plain ?? '', purpose: purposeOf(x) }); }}><option value="">Choose…</option>{([['news', 'News and offers'], ['account', 'About their account']] as const).map(([p, l]) => { const some = t?.filter((x) => purposeOf(x) === p) ?? []; return some.length > 0 && <optgroup key={p} label={l}>{some.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>; })}</select></Field>;
}
/** Subject and text, with templates, the writing help and, for an email, how it will look. */
export function MessageFields({ channel, subject, body, set, kind, postId, purpose }: { channel: string; subject: string; body: string; set: (c: { subject?: string; body?: string; purpose?: Purpose }) => void; kind?: string; postId?: string; purpose?: Purpose }) {
  const [wish, setWish] = useState(''), [busy, setBusy] = useState(false);
  const sms = channel === 'sms', parts = Math.ceil(body.length / (/[^\x00-\x7f]/.test(body) ? 70 : 160)) || 0;
  return <><TemplatePick channel={channel} set={set} />
    <div className="flex gap-2 items-end"><div className="flex-1"><Field label="Or say what it should be about"><input className={inputCls} value={wish} placeholder="Invite them to a 15-minute call next week" onChange={(e) => setWish(e.target.value)} /></Field></div><Button type="button" variant="secondary" disabled={busy || !wish.trim()} onClick={async () => { setBusy(true); await act(async () => set(await server('crm-ai', { action: 'message', channel, description: wish, kind: kind ? KINDS[kind] : '' }))); setBusy(false); }}><Sparkles size={16} />{busy ? 'Writing…' : 'Write'}</Button></div>
    {!sms && <Field label={channel === 'call' ? 'Name of the call' : 'Subject'}><input className={inputCls} value={subject} onChange={(e) => set({ subject: e.target.value })} /></Field>}
    <Field label={channel === 'call' ? 'What to say' : 'Message'} hint={`You can use {{name}}, {{full_name}}, {{company}}, {{country}} and {{link}}.${channel === 'email' ? ' For a button, write [Talk to us]({{link}}) alone on a line. A line that starts with # is a heading.' : ''}${sms && body ? ` ${body.length} letters, ${parts} SMS per person.` : ''}`}><textarea rows={sms ? 5 : 10} className={inputCls} value={body} onChange={(e) => set({ body: e.target.value })} /></Field>{channel === 'email' && <EmailPreview subject={subject} body={body} postId={postId} purpose={purpose} />}</>;
}
export default function Compose({ lead, channel, onClose }: { lead: Lead; channel: 'email' | 'sms'; onClose: () => void }) {
  const [f, setF] = useState<{ subject: string; body: string; purpose: Purpose }>({ subject: '', body: '', purpose: channel === 'email' && !lead.email_ok ? 'account' : 'news' }), [busy, setBusy] = useState(false);
  return <Side title={`${channel === 'email' ? 'Email' : 'SMS'} to ${leadName(lead)}`} onClose={onClose} busy={busy} foot={<Button disabled={busy || !f.body.trim() || unfinished(f.body) || (channel === 'email' && !f.subject.trim())} onClick={async () => { setBusy(true); const ok = await act(() => db.rpc('crm_send_one', { p_lead: lead.id, p_channel: channel, p_subject: f.subject, p_body: f.body, p_purpose: f.purpose }), 'The message is in the outbox. It goes out on the next run.'); setBusy(false); if (ok) onClose(); }}>Send</Button>}>{channel === 'email' && lead.user_id && (lead.email_ok ? <PurposeField value={f.purpose} onChange={(purpose) => setF((o) => ({ ...o, purpose }))} /> : <p className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-3 text-sm">This person has not agreed to news. Write only about their account: security, money, support or rules.</p>)}<MessageFields channel={channel} {...f} kind={lead.kind} set={(c) => setF((o) => ({ ...o, ...c, purpose: channel === 'email' && lead.user_id ? (lead.email_ok ? c.purpose ?? o.purpose : 'account') : 'news' }))} />{unfinished(f.body) && <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">{UNFINISHED}</p>}{channel === 'email' && <p className="text-xs text-text-secondary">The logo, your address and a link to stop emails are added by themselves.</p>}</Side>;
}
