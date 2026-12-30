import { useEffect, useState } from 'react';
import { ArrowLeft, Info, Loader2, MinusCircle, Play, Search, Zap } from 'lucide-react';
import NrtAmount from '@/components/NrtAmount';
import { GAME_IDS, gameAccountError, gameIdProblem, gamePlatforms, isGameCategory } from '@/lib/gameIds';
import { webLink } from '@/lib/links';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../stores/useAuthStore';
import { useTrackingStore } from '../stores/useTrackingStore';

const NAMES: Record<string, string> = { steam: 'Steam', playstation: 'PlayStation', xbox: 'Xbox', oculus_vr: 'Oculus VR', nintendo_switch: 'Nintendo Switch', android: 'Android', ios: 'iOS', web: 'Web' };
const CONSOLES = ['playstation', 'xbox', 'nintendo_switch', 'oculus_vr'];
const opensOn = (c: any) => ([['steam', c.steam_url], ['playstation', c.playstation_url], ['xbox', c.xbox_url], ['oculus_vr', c.oculus_url], ['nintendo_switch', c.nintendo_url], ['android', c.android_url], ['ios', c.ios_url], ['web', c.web_url]] as [string, string | null][])
  .flatMap(([id, url]) => { const to = webLink(url); return to ? [{ id, to }] : []; });

export default function CampaignsPage() {
  const id = useAuthStore((s) => s.profile?.id);
  const { campaigns, fetchCampaigns, isTracking, recentActivity } = useTrackingStore();
  const [loading, setLoading] = useState(!campaigns.length), [tab, setTab] = useState<'all' | 'joined'>('all'), [search, setSearch] = useState('');
  const [busy, setBusy] = useState(''), [message, setMessage] = useState<{ bad?: boolean; text: string } | null>(null), [tip, setTip] = useState('');
  const [game, setGame] = useState<any>(null);

  useEffect(() => { if (id) void fetchCampaigns(id).then(() => setLoading(false)); }, [id]);

  // Joining and leaving work as in the web app: a row for each campaign someone is in.
  const join = async (c: any) => {
    setBusy(c.id);
    const { error } = await supabase.from('user_campaigns').insert({ user_id: id, campaign_id: c.id, status: 'active' });
    const ok = !error || error.code === '23505';
    setMessage(ok ? { text: 'Joined! Use it as you normally do to earn NRT.' } : { bad: true, text: error.message });
    if (ok) setGame(null);
    await fetchCampaigns(id!);
    setBusy('');
  };
  const leave = async (c: any) => {
    setBusy(c.id);
    const { error } = await supabase.from('user_campaigns').delete().eq('user_id', id).eq('campaign_id', c.id);
    setMessage(error ? { bad: true, text: error.message } : { text: `You left ${c.title}.` });
    await fetchCampaigns(id!);
    setBusy('');
  };

  if (game) return <GameAccount userId={id!} campaign={game} busy={!!busy} onBack={() => setGame(null)} onJoin={() => void join(game)} />;

  const shown = campaigns.filter((c) => c.enrolled === (tab === 'joined') && `${c.title} ${c.target_app}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(!!b.is_featured) - Number(!!a.is_featured));

  return (
    <div className="page fade-in">
      <h1 className="title">Campaigns</h1>
      <div className="search"><Search size={16} /><input className="input" aria-label="Search campaigns" placeholder="Search campaigns..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="tabs" role="tablist">
        {(['all', 'joined'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t === 'all' ? 'Available' : 'Joined'}</button>)}
      </div>
      {message && <p role="status" className={`note ${message.bad ? 'bad' : 'good'}`}>{message.text}</p>}

      {loading ? <div className="empty" role="status"><Loader2 size={24} className="spin" />Loading campaigns…</div>
        : !shown.length ? <div className="empty"><Zap size={32} />{tab === 'joined' ? 'You have not joined a campaign yet.' : 'No campaigns found.'}</div> : null}

      {shown.map((c) => {
        const on = opensOn(c), rate = Number(c.reward_rate_per_gb) || 0;
        const counting = c.enrolled && isTracking && recentActivity.some((s) => s.campaign_id === c.id && Date.now() - new Date(s.session_end).getTime() < 5 * 60_000);
        return (
          <article key={c.id} className="glass card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="row">
              <div className="logo">{c.logo_url ? <img src={c.logo_url} alt="" /> : c.title?.[0] ?? '?'}</div>
              <div className="grow">
                <h2 className="cut" style={{ fontSize: 16, fontWeight: 700 }}>{c.title}</h2>
                <p className="muted cut">{c.provider_name} • <span className="accent">{c.category}</span></p>
                {counting && <span className="badge good">Counting now</span>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong className="accent" style={{ fontSize: 14 }}><NrtAmount value={rate} hideUnit /></strong>
                <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>NRT / GB</p>
              </div>
            </div>
            <div className="track"><i style={{ width: `${Math.min(100, (Number(c.budget_spent || 0) / (Number(c.total_budget) || 1)) * 100)}%` }} /></div>
            {c.enrolled ? (
              <>
                <p className="note" style={{ display: 'flex', gap: 8 }}><Info size={14} className="accent" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{c.network_id ? <>Use the <b className="accent">{c.target_app}</b> network to start earning NRT.</> : <>Open <b className="accent">{c.target_app}</b> and use it to start earning NRT.</>}</span></p>
                <div className="between" style={{ fontSize: 12 }}>
                  <span className="muted">Data <b style={{ color: 'var(--text-primary)' }}>{Number(c.enrollment?.data_consumed_gb || 0).toFixed(6)} GB</b></span>
                  <b className="accent"><NrtAmount value={c.enrollment?.nrt_earned} showSign /></b>
                </div>
                <div className="between">
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    {on.map((p) => <button key={p.id} className="chip" onClick={() => CONSOLES.includes(p.id) ? setTip((t) => (t === c.id + p.id ? '' : c.id + p.id)) : void window.open(p.to, '_blank', 'noopener')}>{NAMES[p.id]}</button>)}
                  </div>
                  <button className="round bad" aria-label={`Leave ${c.title}`} title="Leave campaign" disabled={!!busy} onClick={() => void leave(c)}>{busy === c.id ? <Loader2 size={16} className="spin" /> : <MinusCircle size={16} />}</button>
                </div>
                {on.filter((p) => tip === c.id + p.id).map((p) => <p key={p.id} role="status" className="note">Start {c.title} on your {NAMES[p.id]} with the account you linked. The game reports your play time, not this extension.</p>)}
              </>
            ) : (
              <button className="btn-primary" disabled={!!busy} onClick={() => { setMessage(null); if (isGameCategory(c.category)) setGame(c); else void join(c); }}>
                {busy === c.id ? <Loader2 size={16} className="spin" /> : <Play size={16} />} Join Campaign
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}

/** Only a game needs a player ID, so its maker can tell who played. */
function GameAccount({ userId, campaign, busy, onBack, onJoin }: { userId: string; campaign: any; busy: boolean; onBack: () => void; onJoin: () => void }) {
  const platforms = gamePlatforms(campaign);
  const [linked, setLinked] = useState<string[] | null>(null), [platform, setPlatform] = useState(platforms[0]), [name, setName] = useState(''), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const load = async () => { const { data } = await supabase.from('gaming_accounts').select('platform').eq('user_id', userId); setLinked((data ?? []).map((a) => a.platform)); };
  useEffect(() => { void load(); }, []);
  const problem = gameIdProblem(platform, name), has = !!linked?.some((p) => platforms.includes(p));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError('');
    const { error } = await supabase.from('gaming_accounts').insert({ user_id: userId, platform, platform_username: name.trim(), display_name: NAMES[platform] });
    if (error) setError(gameAccountError(error)); else { setName(''); await load(); }
    setSaving(false);
  };
  return (
    <div className="page fade-in">
      <div className="row"><button className="round" aria-label="Back" onClick={onBack}><ArrowLeft size={18} /></button><h1 className="title" style={{ fontSize: 20 }}>Connect Account</h1></div>
      <p className="note">Where do you play <b>{campaign.title}</b>? Add your username on at least one platform.</p>
      <form className="glass card" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div><label className="label" htmlFor="platform">Platform</label>
          <select id="platform" className="input" value={platform} onChange={(e) => { setPlatform(e.target.value); setError(''); }}>{platforms.map((p) => <option key={p} value={p}>{NAMES[p]}{linked?.includes(p) ? ' (connected)' : ''}</option>)}</select></div>
        {linked?.includes(platform) ? <p className="note good">Your {NAMES[platform]} account is connected.</p> : (
          <><div><label className="label" htmlFor="player">{GAME_IDS[platform].label}</label>
            <input id="player" className="input" placeholder={GAME_IDS[platform].example} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></div>
          {(error || problem) && <p role="alert" className="note bad">{error || problem}</p>}
          <button className="btn-secondary" disabled={saving || !name.trim() || !!problem}>{saving && <Loader2 size={16} className="spin" />} Add account</button></>
        )}
      </form>
      <button className="btn-primary" disabled={!has || busy} onClick={onJoin}>{busy && <Loader2 size={16} className="spin" />} Join Campaign</button>
    </div>
  );
}
