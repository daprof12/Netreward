import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus, Trash2, Upload } from 'lucide-react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { Facts, Note, PageHead } from '@/components/admin/list';
import { confirmAction } from '@/lib/confirm';
import { deployNRT, isAddress, launchProblems } from '@/lib/solana-deploy';
import { fromRaw, split, toRaw, type TokenLaunchConfig } from '@/lib/solana-types';
import { detailsFile, publishDetails, readTokenSettings, saveSettings, uploadLogo, type TokenDetails } from '@/lib/tokenSettings';
import { message, readNumber, ui } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

const STEPS = ['Name and logo', 'Rules', 'Who gets it', 'Owner', 'Launch'];
const START: TokenLaunchConfig = {
  name: 'NetReward Token', symbol: 'NRT', uri: '', decimals: 9, supply: '1,000,000,000', transferFeeBasisPoints: 50, maxFee: '5', interestBasisPoints: 0, owner: '',
  buckets: [{ name: 'Rewards pool', address: '', percentage: 40 }, { name: 'Treasury', address: '', percentage: 20 }, { name: 'Team', address: '', percentage: 15 }, { name: 'Liquidity and public', address: '', percentage: 25 }],
};
const ABOUT = 'NetReward Token (NRT) is what people earn in the NetReward app for using partner apps, services and internet providers.';
const DRAFT = 'nrt_launch_draft';
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-6)}`;
const Text = ({ label, hint, ...p }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className="block"><span className={ui.label}>{label}</span><input {...p} className={`${ui.input} ${p.className ?? ''}`} />{hint && <span className="block text-xs text-text-secondary mt-1.5">{hint}</span>}</label>;

export default function AdminTokenLaunch() {
  usePageTitle('Admin — Token Launch');
  const { showToast } = useToastStore(), { connection } = useConnection(), { publicKey, signTransaction } = useWallet(), file = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0), [busy, setBusy] = useState(''), [log, setLog] = useState<string[]>([]), [failed, setFailed] = useState(''), [mint, setMint] = useState(''), [done, setDone] = useState(false), [old, setOld] = useState(''), [logo, setLogo] = useState('');
  const [c, setC] = useState<TokenLaunchConfig>(START), [d, setD] = useState<Omit<TokenDetails, 'name' | 'symbol'>>({ about: ABOUT, website: 'https://netreward.online' }), [published, setPublished] = useState('');
  // Percentages are kept as typed, so "2." does not jump to "2".
  const [fee, setFee] = useState('0.5'), [rate, setRate] = useState('0'), [shares, setShares] = useState(START.buckets.map(b => String(b.percentage)));
  const put = (x: Partial<TokenLaunchConfig>) => setC(v => ({ ...v, ...x })), details = { name: c.name, symbol: c.symbol, ...d }, now = detailsFile(details, logo);

  useEffect(() => {
    readTokenSettings().then(s => { setOld(s.mint); setLogo(s.logo); }, e => showToast(message(e), 'danger'));
    try { const x = JSON.parse(localStorage.getItem(DRAFT) ?? 'null'); if (x?.c?.buckets) { setC({ ...START, ...x.c, uri: '' }); setD(v => ({ ...v, ...x.d })); setFee(x.fee ?? '0.5'); setRate(x.rate ?? '0'); setShares(x.shares ?? x.c.buckets.map((b: any) => String(b.percentage))); } } catch { /* start fresh */ }
  }, [showToast]);
  useEffect(() => { if (!done) try { localStorage.setItem(DRAFT, JSON.stringify({ c, d, fee, rate, shares })); } catch { /* private window */ } }, [c, d, fee, rate, shares, done]);

  // The published file must be the one with the words that are on the screen now.
  const plan = useMemo<TokenLaunchConfig>(() => ({ ...c, uri: published === now ? c.uri : '', transferFeeBasisPoints: Math.round((readNumber(fee) ?? -1) * 100), interestBasisPoints: Math.round((readNumber(rate) ?? -1) * 100), buckets: c.buckets.map((b, i) => ({ ...b, address: b.address.trim(), percentage: readNumber(shares[i] ?? '') ?? 0 })) }), [c, fee, rate, shares, published, now]);
  const wrong = launchProblems(plan), total = Math.round(plan.buckets.reduce((a, b) => a + b.percentage, 0) * 100) / 100, raw = toRaw(plan.supply, plan.decimals), parts = raw ? split(raw, plan.buckets.map(b => b.percentage)) : [];
  const bucket = (i: number, x: Partial<TokenLaunchConfig['buckets'][number]>) => put({ buckets: c.buckets.map((b, n) => (n === i ? { ...b, ...x } : b)) });

  const work = async (name: string, what: () => Promise<string>) => { setBusy(name); try { showToast(await what(), 'success'); } catch (e) { showToast(message(e), 'danger'); } finally { setBusy(''); } };
  const publish = () => work('publish', async () => {
    if (old && !(await confirmAction({ title: 'Replace the details file?', message: 'The token that is in use now reads the same file, so wallets show the new name and logo for it too.', confirmLabel: 'Publish' }))) return 'Nothing was changed.';
    put({ uri: await publishDetails(details, logo) }); setPublished(now); return 'Published. Wallets can read it now.';
  });
  const launch = async () => {
    if (!publicKey || !signTransaction || wrong.length) return;
    if (!(await confirmAction({
      title: old ? 'Replace the token that is in use?' : 'Launch NRT on Solana?', message: `${old ? 'NetReward already has a token. After this, withdrawals are paid in the new one. People who hold the old one keep it, but it is no longer the NRT of the app. ' : ''}A launch costs real SOL and cannot be undone.`,
      details: [...(old ? [['Token in use', short(old)] as [string, string]] : []), ['New supply', `${fromRaw(raw!, plan.decimals)} ${plan.symbol}`], ['Paid by', short(publicKey.toBase58())], ['Rights go to', plan.owner ? short(plan.owner) : 'The wallet that launches']], confirmLabel: 'Launch', danger: true, typeToConfirm: old ? 'REPLACE' : 'LAUNCH',
    }))) return;
    setBusy('launch'); setLog([]); setFailed(''); setMint('');
    try {
      // The address is shown at once. The app switches to the new token only when every step worked.
      const address = await deployNRT(connection, publicKey, signTransaction, plan, m => setLog(l => [...l, m]), m => setMint(m));
      await saveSettings({ nrt_mint_address: address });
      setOld(address); setDone(true); localStorage.removeItem(DRAFT); showToast('NRT is on Solana.', 'success');
    } catch (e) { setFailed(message(e)); } finally { setBusy(''); }
  };

  if (done) return (
    <div className="max-w-3xl space-y-5"><PageHead title="NRT is on Solana" sub="Withdrawals are now paid in this token." busy={false} />
      <section className={`${ui.card} p-5`}><Facts rows={[['Address', <a className="font-mono text-xs break-all underline" href={`https://explorer.solana.com/address/${mint}`} target="_blank" rel="noopener noreferrer">{mint}</a>, mint], ['Supply', raw ? fromRaw(raw, plan.decimals) : ''], ['All rights are with', plan.owner || publicKey?.toBase58()]]} /></section>
      <Note>{plan.owner ? 'Check on Solana that the owner wallet can sign before you tell anyone about the token.' : 'The wallet that launched can still make new NRT, freeze accounts and change the fee. Move these rights to a wallet that needs several signatures before you go public.'}</Note>
      <Note>The server pays withdrawals from the treasury wallet, so that wallet must hold some of the new NRT.</Note>
      <Link className={ui.strong} to="/admin/config/token">See the token</Link>
    </div>
  );
  return (
    <div className="max-w-4xl space-y-5">
      <PageHead title="Token launch" sub="Make the NRT token on Solana, in five steps. Nothing happens on Solana before the last one." busy={false} />
      {old && <Note tone="bad"><b>NetReward already has a token: {short(old)}.</b> A new launch replaces it for all withdrawals. To change its price, name or supply, use <Link className="font-bold underline" to="/admin/config/token">Token configuration</Link> instead.</Note>}
      <ol className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]" aria-label="Steps">{STEPS.map((s, i) => <li key={s} className="flex-1 min-w-28"><button aria-current={i === step ? 'step' : undefined} disabled={!!busy} onClick={() => setStep(i)} className={`w-full min-h-11 text-left border-t-4 pt-2 text-sm ${i === step ? 'border-accent-primary font-bold' : i < step ? 'border-accent-primary/40' : 'border-glass-border text-text-secondary'}`}>{i + 1}. {s}</button></li>)}</ol>
      <section className={`${ui.card} p-5 space-y-5`}>
        {step === 0 && <>
          <div className="grid gap-4 sm:grid-cols-[1fr_9rem]"><Text label="Name" maxLength={32} value={c.name} onChange={e => put({ name: e.target.value })} /><Text label="Short name" maxLength={10} value={c.symbol} onChange={e => put({ symbol: e.target.value.toUpperCase() })} /></div>
          <div className="flex items-center gap-4">{logo ? <img src={logo} alt="Token logo" className="w-16 h-16 rounded-full object-cover border border-glass-border" /> : <span className="w-16 h-16 rounded-full border border-dashed border-glass-border" aria-hidden="true" />}<div><button className={ui.soft} disabled={!!busy} onClick={() => file.current?.click()}><Upload size={16} aria-hidden="true" />{busy === 'logo' ? 'Uploading' : logo ? 'Change logo' : 'Upload logo'}</button><p className="text-xs text-text-secondary mt-1.5">Square picture, smaller than 2 MB.</p></div>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" aria-label="Token logo" className="sr-only" tabIndex={-1} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void work('logo', async () => { setLogo(await uploadLogo(f)); return 'Logo uploaded.'; }); }} /></div>
          <label className="block"><span className={ui.label}>Text shown in wallets</span><textarea rows={3} className={`${ui.input} py-3`} value={d.about} onChange={e => setD({ ...d, about: e.target.value })} /></label>
          <Text label="Website" type="url" value={d.website} onChange={e => setD({ ...d, website: e.target.value.trim() })} hint="It must open when people click it." />
          <div className="flex flex-wrap items-center gap-3"><button className={ui.strong} disabled={!!busy || !logo || published === now} onClick={publish}>{published === now ? <><Check size={16} aria-hidden="true" />Published</> : busy === 'publish' ? 'Publishing' : 'Publish name and logo'}</button>{published !== now && <span className="text-sm text-text-secondary">{logo ? 'Do this after your last change here.' : 'Upload a logo first.'}</span>}</div>
        </>}
        {step === 1 && <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Text label="NRT to make" inputMode="numeric" value={c.supply} onChange={e => put({ supply: e.target.value })} /><Text label="Decimals" type="number" min={0} max={9} value={c.decimals} onChange={e => put({ decimals: Number(e.target.value) })} hint="9 is normal on Solana. It can never be changed." />
            <Text label="Fee on each transfer (%)" inputMode="decimal" value={fee} onChange={e => setFee(e.target.value)} hint="Taken in NRT whenever somebody sends NRT on Solana." /><Text label="Highest fee for one transfer (NRT)" inputMode="decimal" value={c.maxFee} onChange={e => put({ maxFee: e.target.value })} hint={plan.transferFeeBasisPoints > 0 && Number(c.maxFee.replace(/,/g, '')) > 0 ? `Reached when somebody sends ${Math.round((Number(c.maxFee.replace(/,/g, '')) * 10000) / plan.transferFeeBasisPoints).toLocaleString('en-US')} NRT or more.` : undefined} />
            <Text label="Interest a year (%)" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} hint="Wallets only show a growing number. No NRT is made for it. Leave 0 if you are not sure." />
          </div>
        </>}
        {step === 2 && <>
          <p className="text-sm text-text-secondary">The whole supply is made at the launch and sent to these addresses.</p>
          <ul className="space-y-4">{c.buckets.map((b, i) => <li key={i} className="grid gap-3 sm:grid-cols-[1fr_6rem_2.75rem] items-end border-b border-glass-border pb-4">
            <Text label="Name" value={b.name} onChange={e => bucket(i, { name: e.target.value })} /><Text label="Share (%)" inputMode="decimal" value={shares[i] ?? ''} onChange={e => setShares(shares.map((s, n) => (n === i ? e.target.value : s)))} /><button className={`${ui.soft} !px-0`} aria-label={`Remove ${b.name || 'part'}`} disabled={c.buckets.length < 2} onClick={() => { put({ buckets: c.buckets.filter((_, n) => n !== i) }); setShares(shares.filter((_, n) => n !== i)); }}><Trash2 size={16} /></button>
            <div className="sm:col-span-3"><Text label="Solana address" className="font-mono" spellCheck={false} value={b.address} onChange={e => bucket(i, { address: e.target.value })} hint={b.address && !isAddress(b.address) ? 'This is not a Solana address.' : parts[i] ? `Gets ${fromRaw(parts[i], plan.decimals)} ${plan.symbol}` : undefined} /></div>
          </li>)}</ul>
          <div className="flex flex-wrap items-center justify-between gap-3"><button className={ui.soft} disabled={c.buckets.length >= 5} onClick={() => { put({ buckets: [...c.buckets, { name: '', address: '', percentage: 0 }] }); setShares([...shares, '']); }}><Plus size={16} aria-hidden="true" />Add a part</button><b className={total === 100 ? ui.good : ui.bad}>{total}% of 100%</b></div>
        </>}
        {step === 3 && <>
          <p className="text-sm">Whoever owns the token can make new NRT, freeze accounts, change the fee and change the name. A wallet that needs several signatures, for example a Squads vault, is safest.</p>
          <Text label="Owner wallet" className="font-mono" spellCheck={false} value={c.owner} onChange={e => put({ owner: e.target.value.trim() })} hint={c.owner && !isAddress(c.owner) ? 'This is not a Solana address.' : 'Empty: the wallet that launches keeps all rights.'} />
          {c.owner ? <Note>All rights move to this address in the last step and you cannot take them back. Copy the vault address, not the settings address of the multi-signature wallet.</Note> : <Note>With one wallet as owner, one stolen key is enough to make endless NRT.</Note>}
        </>}
        {step === 4 && <>
          <Facts rows={[['Name', `${plan.name} (${plan.symbol})`], ['Supply', raw ? fromRaw(raw, plan.decimals) : 'Not set'], ['Decimals', String(plan.decimals)], ['Transfer fee', plan.transferFeeBasisPoints > 0 ? `${plan.transferFeeBasisPoints / 100}%, at most ${plan.maxFee} NRT` : 'None'], ['Interest', plan.interestBasisPoints > 0 && `${plan.interestBasisPoints / 100}% a year`], ...plan.buckets.map((b, i) => [b.name || 'Part', `${b.percentage}%, ${parts[i] ? fromRaw(parts[i], plan.decimals) : '0'} to ${b.address ? short(b.address) : 'no address'}`] as [string, string]), ['Owner', plan.owner ? short(plan.owner) : 'The wallet that launches'], ['Network', 'Solana, the real one']]} />
          {wrong.length > 0 ? <Note tone="bad"><b>Not ready yet</b><ul className="list-disc pl-5 mt-1">{wrong.map(w => <li key={w}>{w}</li>)}</ul></Note> : <Note tone="plain">Your wallet asks you to sign {plan.owner ? 'four' : 'three'} times. Keep this page open until it is done, and have at least 0.05 SOL in the wallet.</Note>}
          <div className="flex flex-wrap items-center gap-3"><WalletMultiButton /><button className={ui.strong} disabled={!!busy || !publicKey || wrong.length > 0} onClick={launch}>{busy === 'launch' ? 'Launching' : 'Launch NRT'}</button></div>
          {(log.length > 0 || failed) && <div className="rounded-xl border border-glass-border p-4"><ol role="status" className="space-y-1 text-sm">{log.map((l, i) => <li key={i}>{l}</li>)}</ol>{failed && <p role="alert" className={`mt-2 text-sm font-bold ${ui.bad}`}>{failed}</p>}{failed && mint && <p className="mt-2 text-sm">The token <span className="font-mono text-xs break-all">{mint}</span> exists on Solana, but the launch is not complete. The app still uses {old ? 'the old token' : 'no token'}. Keep this address.</p>}</div>}
        </>}
      </section>
      <div className="flex justify-between"><button className={ui.soft} disabled={!step || !!busy} onClick={() => setStep(step - 1)}>Back</button>{step < 4 && <button className={ui.strong} disabled={!!busy} onClick={() => setStep(step + 1)}>Next</button>}</div>
    </div>
  );
}
