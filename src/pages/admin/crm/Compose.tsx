import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { act, db, inputCls, KINDS, leadName, server, useLoad, type Lead } from './lib';
import { Field, Side } from './ui';
import { Button } from '@/components/ui/Button';

export interface Template { id: string; name: string; channel: string; target_type: string; subject: string | null; body_plain: string | null; is_active: boolean; }
/** Subject and text, with templates and the writing help. */
export function MessageFields({ channel, subject, body, set, kind }: { channel: string; subject: string; body: string; set: (c: { subject?: string; body?: string }) => void; kind?: string }) {
  const { data: t } = useLoad<Template[]>(() => db.from('crm_message_templates').select('id,name,channel,target_type,subject,body_plain,is_active').eq('is_active', true).eq('channel', channel).order('name'), [channel]), [wish, setWish] = useState(''), [busy, setBusy] = useState(false);
  const sms = channel === 'sms', parts = Math.ceil(body.length / (/[^\x00-\x7f]/.test(body) ? 70 : 160)) || 0;
  return <><Field label="Start from a template"><select className={inputCls} value="" onChange={(e) => { const x = t?.find((k) => k.id === e.target.value); if (x) set({ subject: x.subject ?? '', body: x.body_plain ?? '' }); }}><option value="">Choose…</option>{t?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
    <div className="flex gap-2 items-end"><div className="flex-1"><Field label="Or say what it should be about"><input className={inputCls} value={wish} placeholder="Invite them to a 15-minute call next week" onChange={(e) => setWish(e.target.value)} /></Field></div><Button type="button" variant="secondary" disabled={busy || !wish.trim()} onClick={async () => { setBusy(true); await act(async () => set(await server('crm-ai', { action: 'message', channel, description: wish, kind: kind ? KINDS[kind] : '' }))); setBusy(false); }}><Sparkles size={16} />{busy ? 'Writing…' : 'Write'}</Button></div>
    {!sms && <Field label={channel === 'call' ? 'Name of the call' : 'Subject'}><input className={inputCls} value={subject} onChange={(e) => set({ subject: e.target.value })} /></Field>}
    <Field label={channel === 'call' ? 'What to say' : 'Message'} hint={`You can use {{name}}, {{full_name}}, {{company}}, {{country}} and {{link}}.${sms && body ? ` ${body.length} letters, ${parts} SMS per person.` : ''}`}><textarea rows={sms ? 5 : 10} className={inputCls} value={body} onChange={(e) => set({ body: e.target.value })} /></Field></>;
}
export default function Compose({ lead, channel, onClose }: { lead: Lead; channel: 'email' | 'sms'; onClose: () => void }) {
  const [f, setF] = useState({ subject: '', body: '' }), [busy, setBusy] = useState(false);
  return <Side title={`${channel === 'email' ? 'Email' : 'SMS'} to ${leadName(lead)}`} onClose={onClose} busy={busy} foot={<Button disabled={busy || !f.body.trim() || (channel === 'email' && !f.subject.trim())} onClick={async () => { setBusy(true); const ok = await act(() => db.rpc('crm_send_one', { p_lead: lead.id, p_channel: channel, p_subject: f.subject, p_body: f.body }), 'The message is in the outbox. It goes out on the next run.'); setBusy(false); if (ok) onClose(); }}>Send</Button>}><MessageFields channel={channel} {...f} kind={lead.kind} set={(c) => setF((o) => ({ ...o, ...c }))} />{channel === 'email' && <p className="text-xs text-text-secondary">Your address and a link to stop emails are added by themselves.</p>}</Side>;
}
