import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { btn, Facts, Kind, List, Note, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { byIds, count, loadAll, useRows, words } from '@/lib/adminList';
import { KycImage } from '@/components/ui/KycImage';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { daysAgo, message, ui, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Request {
  id: string; user_id: string; target_role: string; status: 'pending' | 'approved' | 'rejected'; admin_note: string | null; created_at: string; reviewed_at: string | null; reviewed_by: string | null; reviewer?: string;
  user_email: string | null; user_display_name: string | null; legal_name?: string | null; id_doc_type: string | null;
  selfie_url: string | null; id_doc_url: string | null; biz_reg_url: string | null; isp_license_url: string | null; store_proof_url: string | null; logo_url: string | null;
  business_name: string | null; website: string | null; business_email: string | null; phone_number: string | null; business_address: string | null;
}
const ROLE: Record<string, string> = { user: 'Person', sp: 'Service provider', isp: 'Internet provider', store: 'Store' };
const STATUS: Record<string, [string, Tone]> = { pending: ['Waiting', 'warn'], approved: ['Approved', 'good'], rejected: ['Refused', 'bad'] };
const REASONS = ['The photo is not clear enough to compare.', 'The ID is not readable or has expired.', 'The name on the ID does not match the account.', 'The business papers are missing or not readable.'];
const name = (r: Request) => r.business_name || r.user_display_name || r.user_email || 'No name';
/** Only web addresses may become a link: the text comes from the applicant. */
const site = (s: string | null) => { if (!s) return null; try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

async function load() {
  const rows = await loadAll<Request>((a, b) => supabase.from('kyc_view').select('*').order('created_at', { ascending: false }).order('id').range(a, b));
  // The name of the reviewer is extra: without it the list still works.
  const who = await byIds<{ id: string; display_name: string | null; email: string }>(rows.map(r => r.reviewed_by), ids => supabase.from('users').select('id, display_name, email').in('id', ids)).catch(() => new Map());
  const names = await byIds<{ id: string; legal_name: string | null }>(rows.map(r => r.id), ids => supabase.from('kyc_submissions').select('id, legal_name').in('id', ids)).catch(() => new Map());
  return rows.map(r => ({ ...r, reviewer: r.reviewed_by ? who.get(r.reviewed_by)?.display_name || who.get(r.reviewed_by)?.email : undefined, legal_name: names.get(r.id)?.legal_name }));
}
const Status = ({ s }: { s: string }) => { const [l, t] = STATUS[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };

export default function AdminKYC() {
  usePageTitle('Admin — KYC');
  const { showToast } = useToastStore();
  const data = useRows(load, ['kyc_submissions']);
  const rows = data.rows ?? [], waiting = rows.filter(r => r.status === 'pending'), oldest = waiting.at(-1);
  const [picked, setPicked] = useState<Record<string, string>>({ status: 'pending' });
  const [openId, setOpenId] = useState<string | null>(null), [legal, setLegal] = useState(''), [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const r = rows.find(x => x.id === openId) ?? null, link = site(r?.website ?? null);

  const decide = async (approve: boolean) => {
    if (!r) return;
    if (approve && !/\p{L}{2}/u.test(legal)) return setError('Write the full name from the ID. Bank withdrawals are checked against it.');
    if (!approve && note.trim().length < 5) return setError('Write why, so the person knows what to change.');
    setError('');
    if (!(await confirmAction({ title: approve ? 'Approve this request?' : 'Refuse this request?', message: approve ? `${r.user_email} becomes verified as ${(ROLE[r.target_role] ?? 'person').toLowerCase()} at once and gets a notice.` : `${r.user_email} gets a notice with your reason and can send new documents.`, confirmLabel: approve ? 'Approve' : 'Refuse', danger: !approve }))) return;
    setBusy(true);
    if (approve && legal.trim() !== (r.legal_name ?? '')) { // the reviewer corrected the name
      const { data: kept, error: e } = await supabase.from('kyc_submissions').update({ legal_name: legal.trim() }).eq('id', r.id).select('id');
      if (e || !kept?.length) { setBusy(false); setError(e ? message(e) : 'The name could not be saved. Refresh the page and try again.'); return; }
    }
    const { error: e } = await supabase.rpc('admin_review_kyc', { p_id: r.id, p_approve: approve, p_note: note.trim() || null });
    setBusy(false);
    if (e) { setError(e.code === 'PGRST202' ? 'This needs database script 40, which has not run yet.' : message(e)); void data.reload(); return; }
    showToast(approve ? 'Approved. The person was told.' : 'Refused. The person was told why.', 'success');
    setOpenId(null); void data.reload();
  };

  return (
    <div className="space-y-5">
      <PageHead title="KYC Review" sub="People who sent documents to prove who they are, or to open a business account." busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: 'Waiting for you', value: String(waiting.length), warn: waiting.length > 0, note: oldest ? `Oldest: ${daysAgo(oldest.created_at)}` : 'Nothing to do', pick: () => setPicked({ status: 'pending' }) },
        { label: 'Approved', value: String(rows.filter(x => x.status === 'approved').length), pick: () => setPicked({ status: 'approved' }) },
        { label: 'Refused', value: String(rows.filter(x => x.status === 'rejected').length), pick: () => setPicked({ status: 'rejected' }) },
        { label: 'All requests', value: String(rows.length), pick: () => setPicked({}) },
      ]} />
      <List data={data} name="Requests" id={x => x.id} hint="Name, email or business" picked={picked} setPicked={setPicked} date={x => x.created_at}
        find={x => [x.user_email, x.user_display_name, x.business_name, x.business_email]}
        filters={[{ key: 'status', label: 'Status', of: x => x.status, names: s => STATUS[s]?.[0] ?? words(s), order: ['pending', 'approved', 'rejected'] }, { key: 'role', label: 'Wants to be', of: x => x.target_role, names: ROLE }]}
        total={x => count(x.length, 'request')}
        columns={[
          { head: 'Who', sort: x => name(x).toLowerCase(), cell: x => <Two top={name(x)} under={x.user_email} /> },
          { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <Status s={x.status} /> },
          { head: 'Wants to be', sort: x => x.target_role, cell: x => <Kind>{ROLE[x.target_role] ?? words(x.target_role)}</Kind> },
          { head: 'Sent', sort: x => x.created_at, cell: x => when(x.created_at) },
          { head: 'Decided by', cell: x => (x.status === 'pending' ? '–' : x.reviewer ?? 'Not recorded') },
        ]}
        open={x => { setOpenId(x.id); setLegal(x.legal_name ?? ''); setNote(''); setError(''); }} openLabel={x => (x.status === 'pending' ? 'Review' : 'Open')}
        file={{ name: 'netreward-kyc', head: ['Name', 'Email', 'Business', 'Wants to be', 'Status', 'Sent', 'Decided', 'Decided by', 'Note'], row: x => [x.user_display_name, x.user_email, x.business_name, x.target_role, x.status, x.created_at, x.reviewed_at, x.reviewer, x.admin_note] }}
        empty="Nobody has sent documents yet." />

      <Window open={!!r} close={() => setOpenId(null)} title={r ? name(r) : 'Request'} busy={busy} wide>
        {r && <>
          <p className="flex flex-wrap items-center gap-3 text-sm"><Kind>Wants to be: {ROLE[r.target_role] ?? words(r.target_role)}</Kind><Status s={r.status} /></p>
          <section><h3 className="font-bold mb-2">Photo and documents</h3>
            <Note>Compare the photo with the ID yourself. The app asks people to turn their head but does not check it, so the photo does not prove that a real person was in front of the camera.</Note>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">{([['Photo', r.selfie_url], [r.id_doc_type ? words(r.id_doc_type) : 'ID', r.id_doc_url], ['Business registration', r.biz_reg_url], ['Provider licence', r.isp_license_url], ['Proof of the store', r.store_proof_url], ['Logo', r.logo_url]] as [string, string | null][]).filter(([, u]) => u).map(([l, u]) => (
              <button key={l} type="button" aria-label={`Open ${l}`} className="text-left rounded-xl border border-glass-border overflow-hidden hover:border-accent-primary" onClick={e => { const s = e.currentTarget.querySelector('img')?.src; if (s) window.open(s, '_blank', 'noopener'); }}><KycImage src={u!} alt={l} className="w-full h-36 object-contain bg-black/80 text-xs text-white" /><span className="block px-3 py-2 text-sm font-bold">{l}</span></button>))}</div>
          </section>
          <Facts rows={[
            ['Name on the ID', r.legal_name || 'Not given'], ['Name in the app', r.user_display_name], ['Email', r.user_email], ['Business', r.business_name], ['Business email', r.business_email], ['Phone', r.phone_number], ['Address', r.business_address],
            ['Website', r.website && (link ? <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="text-accent-primary inline-flex items-center gap-1">{r.website}<ExternalLink size={13} aria-hidden="true" /></a> : r.website)],
            ['Sent', when(r.created_at)], ['Decided', r.reviewed_at && r.status !== 'pending' ? `${when(r.reviewed_at)}${r.reviewer ? ` by ${r.reviewer}` : ''}` : null], ['Note', r.admin_note],
          ]} />
          {r.status === 'pending' && <div className="space-y-3">
            <div><label className={ui.label} htmlFor="k-name">Full name, exactly as on the ID</label><input id="k-name" maxLength={120} className={ui.input} value={legal} onChange={e => { setLegal(e.target.value); setError(''); }} /><p className="text-xs text-text-secondary mt-1.5">Compare it with the document and correct it if needed. Bank withdrawals only go to an account in this name.</p></div>
            <div><label className={ui.label} htmlFor="k-note">Note to the person (needed when you refuse)</label><textarea id="k-note" rows={3} maxLength={1000} className={`${ui.input} py-3`} value={note} onChange={e => { setNote(e.target.value); setError(''); }} /></div>
            <div className="flex flex-wrap gap-2">{REASONS.map(x => <button key={x} type="button" className="min-h-10 px-3 rounded-lg border border-glass-border text-xs text-left hover:bg-bg-secondary" onClick={() => { setNote(x); setError(''); }}>{x}</button>)}</div>
            {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
            <div className="flex flex-wrap gap-2 justify-end"><button className={btn.bad} disabled={busy} onClick={() => decide(false)}>Refuse</button><button className={btn.good} disabled={busy} onClick={() => decide(true)}>{busy ? 'Saving' : 'Approve'}</button></div>
          </div>}
        </>}
      </Window>
    </div>
  );
}
