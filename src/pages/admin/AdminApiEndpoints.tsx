import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { btn, Facts, List, Note, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

type Who = 'Partners' | 'The app' | 'Admins' | 'Payment companies' | 'The database';
/** `web`: a browser may ask this address, so this page can test it. */
interface Address { path: string; name: string; what: string; how: string; who: Who; key: string; web: boolean; limit?: string; example?: string }
/** The server functions of the platform (supabase/functions). This list is the code's own, so change it together with them. */
const ALL: Address[] = [
  { path: 'tracking', name: 'Usage reports', how: 'POST', who: 'Partners', key: 'API key and signature, or a signed-in user', web: true, limit: '600 calls a minute for a partner, 60 for a person, 100 reports in one call', what: 'Partners and the browser add-on send how much people used. Counts the data and pays the NRT.', example: '{ "events": [{ "member_id": "…", "session_id": "…", "activity": "session", "bytes_down": 52428800, "bytes_up": 1048576, "duration_seconds": 600 }] }' },
  { path: 'tracking/link', name: 'Link a member', how: 'POST', who: 'Partners', key: 'API key and signature', web: true, limit: '600 calls a minute', what: 'Turns the code a person typed in the partner’s app into a member number.', example: '{ "code": "AB12C-D34EF" }' },
  { path: 'checkout-sessions', name: 'Pay with NRT', how: 'POST, GET', who: 'Partners', key: 'API key', web: true, what: 'A shop asks for a payment and later checks if it was paid.' },
  { path: 'create-payment-intent', name: 'Start a card payment', how: 'POST', who: 'The app', key: 'Signed-in user', web: true, what: 'Starts buying NRT with Paystack or Flutterwave.' },
  { path: 'opay-create-payment', name: 'Start an OPay payment', how: 'POST', who: 'The app', key: 'Signed-in user', web: true, what: 'Starts buying NRT with OPay.' },
  { path: 'get-location', name: 'Country of a person', how: 'POST', who: 'The app', key: 'Signed-in user', web: true, what: 'Finds country and internet provider, so the app shows campaigns nearby.' },
  { path: 'auto-generate-wallet', name: 'Make a Solana address', how: 'POST', who: 'The app', key: 'Signed-in user', web: true, what: 'Gives an account its own Solana address. The secret key is stored encrypted.' },
  { path: 'dispense-nrt', name: 'Pay out NRT on Solana', how: 'POST', who: 'Admins', key: 'Admin for withdrawals', web: true, what: 'Sends an approved withdrawal from the treasury wallet.' },
  { path: 'opay-query-status', name: 'Check an OPay payment', how: 'POST', who: 'Admins', key: 'Admin for payments', web: true, what: 'Asks OPay about a payment and credits it if a notice was missed.' },
  { path: 'crm-worker', name: 'CRM engine', how: 'POST', who: 'Admins', key: 'Timer key, or an admin for the CRM', web: true, what: 'Sends waiting messages, publishes posts and moves automations on.' },
  { path: 'crm-send-message', name: 'Send a CRM message', how: 'POST', who: 'Admins', key: 'Admin for the CRM', web: true, what: 'Sends one email or SMS to a contact.' },
  { path: 'crm-ai', name: 'CRM writing help', how: 'POST', who: 'Admins', key: 'Admin for the CRM', web: true, what: 'Writes drafts for posts and messages.' },
  { path: 'crm-connect', name: 'Connect social accounts', how: 'GET, POST', who: 'Admins', key: 'Admin for the CRM', web: true, what: 'Connects Facebook, LinkedIn, X and others.' },
  { path: 'crm-scrape-leads', name: 'Find contacts', how: 'POST', who: 'Admins', key: 'Admin for the CRM', web: true, what: 'Looks for business contacts on public pages.' },
  { path: 'paystack-webhook', name: 'Paystack notices', how: 'POST', who: 'Payment companies', key: 'Paystack signature', web: false, what: 'Paystack tells us that a payment succeeded.' },
  { path: 'flutterwave-webhook', name: 'Flutterwave notices', how: 'POST', who: 'Payment companies', key: 'Flutterwave secret', web: false, what: 'Flutterwave tells us that a payment succeeded.' },
  { path: 'opay-callback', name: 'OPay notices', how: 'POST', who: 'Payment companies', key: 'Checked again with OPay', web: false, what: 'OPay tells us to look at a payment.' },
  { path: 'dispatch-merchant-webhook', name: 'Tell partners about payments', how: 'POST', who: 'The database', key: 'Decides nothing by itself', web: false, what: 'Sends waiting payment notices to the addresses of partners.' },
];
const BASE = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/functions/v1/`;
type Answer = { ok: boolean; ms: number } | undefined;
const say = (a: Address, r: Answer, busy: boolean): [string, Tone] => (!a.web ? ['Servers only', 'plain'] : !r ? [busy ? 'Checking' : 'Not checked', 'plain'] : r.ok ? [`Answers, ${r.ms.toLocaleString('en-US')} ms`, r.ms > 3000 ? 'warn' : 'good'] : ['No answer', 'bad']);

export default function AdminApiEndpoints() {
  usePageTitle('Admin — API & Endpoints');
  const { showToast } = useToastStore();
  const [got, setGot] = useState<Record<string, Answer>>({}), [busy, setBusy] = useState(false), [at, setAt] = useState<Date | null>(null), [openPath, setOpenPath] = useState<string | null>(null);
  // "OPTIONS" only asks if an address is there. Nothing is paid, sent or changed by it.
  const check = useCallback(async () => {
    setBusy(true);
    const list = ALL.filter(a => a.web && !a.path.includes('/'));
    const one = async (a: Address) => {
      const t = performance.now(); let ok = false;
      try { ok = (await fetch(BASE + a.path, { method: 'OPTIONS', signal: AbortSignal.timeout(12000) })).ok; } catch { /* no answer */ }
      setGot(g => ({ ...g, [a.path]: { ok, ms: Math.round(performance.now() - t) } }));
    };
    for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(one));
    setAt(new Date()); setBusy(false);
  }, []);
  useEffect(() => { void check(); }, [check]);
  const of = (a: Address) => got[a.path.split('/')[0]], a = ALL.find(x => x.path === openPath) ?? null, web = ALL.filter(x => x.web), up = web.filter(x => of(x)?.ok).length, down = web.filter(x => of(x)?.ok === false), slow = Math.max(0, ...Object.values(got).map(r => (r?.ok ? r.ms : 0)));
  const data = { rows: ALL, error: '', busy, reload: check, setRows: () => {} };
  const curl = a ? `curl -X ${a.how.split(',')[0]} "${BASE}${a.path}" -H "Content-Type: application/json" -H "x-sp-api-key: YOUR_API_KEY"${a.example ? ` -d '${a.example}'` : ''}` : '';

  return (
    <div className="space-y-5">
      <PageHead title="API & Endpoints" sub="The server addresses of NetReward, who may call them, and if they answer now." busy={busy} reload={check} />
      <Stats ready={!!at || Object.keys(got).length > 0} items={[
        { label: 'Addresses', value: String(ALL.length), note: `${ALL.filter(x => x.who === 'Partners').length} for partners` }, { label: 'Answer now', value: `${up} of ${web.length}`, warn: down.length > 0, note: at ? `Checked at ${at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : 'Checking' },
        { label: 'No answer', value: String(down.length), warn: down.length > 0, note: down.length ? down.map(x => x.name).slice(0, 2).join(', ') : 'Nothing is down' }, { label: 'Slowest answer', value: slow ? `${slow.toLocaleString('en-US')} ms` : '–', note: 'From this computer' },
      ]} />
      <section className="bg-bg-card border border-glass-border rounded-2xl p-4 flex flex-wrap items-center gap-3"><div className="flex-1 min-w-56"><h2 className="font-bold">Guides for partners</h2><p className="text-sm text-text-secondary mt-1">These pages explain keys, signatures and examples. Send them to a new partner.</p></div><Link className={btn.soft} to="/documentation/sdk">Usage reports</Link><Link className={btn.soft} to="/documentation/payment">Payments</Link></section>
      <List data={data} name="Addresses" id={x => x.path} hint="Name or address" find={x => [x.name, x.path, x.what]} filters={[{ key: 'who', label: 'Used by', of: x => x.who }, { key: 'state', label: 'State', of: x => (!x.web ? 'Servers only' : of(x)?.ok === false ? 'No answer' : of(x)?.ok ? 'Answers' : 'Not checked') }]}
        columns={[
          { head: 'Address', sort: x => x.name, cell: x => <Two top={x.name} under={<span className="font-mono">/{x.path}</span>} /> }, { head: 'State', phone: 'side', cell: x => { const [l, t] = say(x, of(x), busy); return <Tag tone={t}>{l}</Tag>; } },
          { head: 'Used by', sort: x => x.who, cell: x => x.who }, { head: 'Needs', cell: x => <span className="text-text-secondary">{x.key}</span> },
        ]}
        open={x => setOpenPath(x.path)} empty="No addresses." />
      <Window open={!!a} close={() => setOpenPath(null)} title={a?.name ?? ''} wide>
        {a && <>
          <Tag tone={say(a, of(a), busy)[1]}>{say(a, of(a), busy)[0]}</Tag><p className="text-sm">{a.what}</p>
          <Facts rows={[['Full address', <span className="font-mono text-xs break-all">{BASE}{a.path}</span>, BASE + a.path], ['Method', a.how], ['Used by', a.who], ['Needs', a.key], ['Limit', a.limit ?? 'No own limit']]} />
          {a.who === 'Partners' && <section><h3 className="font-bold mb-2">Example</h3><pre className="rounded-xl bg-bg-secondary border border-glass-border p-3.5 text-xs whitespace-pre-wrap break-all">{curl}</pre><button className={`${btn.soft} mt-3`} onClick={() => navigator.clipboard.writeText(curl).then(() => showToast('Copied', 'success'), () => showToast('Could not copy', 'danger'))}>Copy the example</button>{a.path.startsWith('tracking') && <p className="text-xs text-text-secondary mt-3">A partner also signs each call. The guide for usage reports shows how.</p>}</section>}
          {!a.web && <Note tone="plain">A browser cannot test this address. It works when payments of that company arrive.</Note>}
        </>}
      </Window>
    </div>
  );
}
