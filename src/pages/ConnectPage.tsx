import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Check, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import NrtLogo from '@/components/ui/NrtLogo';
import { finishConnection, getConnectionInfo, startConnection, type ConnectionInfo, type FinishedConnection } from '@/lib/partnerReporting';
import { webLink } from '@/lib/links';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePageTitle } from '@/hooks/usePageTitle';

const main = 'btn btn-primary w-full';
const soft = 'btn btn-secondary w-full';
const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="min-h-[80dvh] grid place-items-center p-4"><div className="w-full max-w-sm bg-bg-card border border-glass-border rounded-3xl p-6 text-center space-y-5">{children}</div></div>
);
/** Partners link here from their own site. /connect/service/ID always asks first, then sends the person to the partner. The partner sends them back to /connect/done. */
export function ConnectStart() {
  const { kind = '', id = '' } = useParams(), [params] = useSearchParams(), navigate = useNavigate(), { user } = useAuthStore();
  const [info, setInfo] = useState<ConnectionInfo | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  usePageTitle('Connect a partner');

  const go = async () => {
    setBusy(true); setError('');
    try {
      const url = webLink(await startConnection(kind, id, params.get('from') === 'partner'));
      if (!url) throw new Error('This partner has no valid address.');
      window.location.assign(url);
    } catch (e: any) { setError(e.message || 'Could not connect'); setBusy(false); }
  };
  useEffect(() => {
    getConnectionInfo(kind, id).then(i => {
      if (!i) { setError('This partner is not available.'); return; }
      setInfo(i);
    }).catch(e => setError(e.message));
  }, [kind, id]);

  if (!info) return <Frame>{error ? <><XCircle size={40} className="mx-auto text-red-500" /><p className="text-sm text-text-primary">{error}</p><button className={soft} onClick={() => navigate('/campaigns')}>Go to campaigns</button></> : <Loader2 className="mx-auto animate-spin text-text-secondary" />}</Frame>;
  return (
    <Frame>
      <div className="flex items-center justify-center gap-3">
        <span className="w-14 h-14 rounded-2xl bg-bg-secondary grid place-items-center"><NrtLogo size={32} /></span>
        <ArrowLeftRight size={18} className="text-text-secondary" aria-hidden="true" />
        {info.logo_url && webLink(info.logo_url) ? <img src={info.logo_url} alt="" className="w-14 h-14 rounded-2xl object-cover bg-bg-secondary" /> : <span className="w-14 h-14 rounded-2xl bg-bg-secondary grid place-items-center text-xl font-black">{info.name[0]}</span>}
      </div>
      <div>
        <h1 className="text-xl font-bold text-text-primary">Connect {info.name}</h1>
        <p className="text-sm text-text-secondary mt-1">as {user?.email}</p>
      </div>
      <ul className="text-sm text-text-primary text-start space-y-2">
        {[`${info.connects.join(' and ')} can report how much you use, so you earn NRT`, 'It works on every device where you use that account', 'It does not see your email, wallet or password', 'You can disconnect at any time'].map(t => (
          <li key={t} className="flex gap-2"><Check size={16} className="shrink-0 mt-0.5 text-accent-primary" />{t}</li>))}
      </ul>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <div className="space-y-2">
        <button className={main} onClick={go} disabled={busy}>{busy ? <><Loader2 size={16} className="animate-spin" /> Opening {info.name}</> : info.connected ? 'Connect again' : 'Authenticate'}</button>
        <button className={soft} onClick={() => navigate('/campaigns?tab=joined')}>Not now</button>
      </div>
      <p className="text-xs text-text-secondary">You go to {info.host} and come straight back.</p>
    </Frame>
  );
}

/** The partner sent the person back. Only the account that started the connection can finish it. */
export function ConnectDone() {
  const { hash } = useLocation(), navigate = useNavigate(), queryClient = useQueryClient();
  const [done, setDone] = useState<FinishedConnection | null>(null), [error, setError] = useState(''), started = useRef(false);
  usePageTitle('Connect a partner');
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = hash.slice(1);
    window.history.replaceState(window.history.state, '', window.location.pathname + (window.location.hash.startsWith('#/') ? '#/connect/done' : '')); // the token doesn't stay in the address
    finishConnection(token).then(d => {
      void queryClient.invalidateQueries({ queryKey: ['linkable_campaigns'] });
      void queryClient.invalidateQueries({ queryKey: ['devices'] });
      void queryClient.invalidateQueries({ queryKey: ['linked_accounts'] });
      const back = webLink(d.back);
      if (d.from_partner && back) window.location.replace(back); // they started at the partner, so that is where they go on
      else setDone(d);
    }).catch(e => setError(e.message || 'Could not connect'));
  }, [hash, queryClient]);

  if (error) return <Frame><XCircle size={40} className="mx-auto text-red-500" /><h1 className="text-xl font-bold text-text-primary">Not connected</h1><p className="text-sm text-text-secondary">{error}</p><button className={main} onClick={() => navigate('/campaigns?tab=joined')}>Back to my campaigns</button></Frame>;
  if (!done) return <Frame><Loader2 className="mx-auto animate-spin text-text-secondary" /><p className="text-sm text-text-secondary">Connecting</p></Frame>;
  return (
    <Frame>
      <CheckCircle2 size={48} className="mx-auto text-accent-primary" />
      <h1 className="text-xl font-bold text-text-primary">{done.connects.join(' and ')} connected</h1>
      <p className="text-sm text-text-secondary">{done.account_name ? `Your account there: ${done.account_name}. ` : ''}Use it on any device, as you normally do. Your joined campaigns earn from now on.</p>
      {done.player && <p className="text-sm text-text-primary bg-bg-secondary rounded-xl p-3">{done.player.state === 'linked' ? <>Your player ID <b>{done.player.id}</b> was added and confirmed.</> : <>The player ID <b>{done.player.id}</b> already belongs to another NetReward account, so games there do not earn. Write to support if it is yours.</>}</p>}
      <div className="space-y-2">
        <button className={main} onClick={() => navigate('/campaigns?tab=joined', { replace: true })}>My campaigns</button>
        <button className={soft} onClick={() => navigate('/devices', { replace: true })}>My devices</button>
      </div>
    </Frame>
  );
}
