import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Snowflake } from 'lucide-react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { PublicKey, SystemProgram } from '@solana/web3.js';
import { TOKEN_2022_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction, createMintToInstruction, getAssociatedTokenAddressSync } from '@solana/spl-token';
import { Field, createUpdateFieldInstruction } from '@solana/spl-token-metadata';
import { Facts, Note, PageHead, Stats, Tabs, Tag } from '@/components/admin/list';
import { confirmAction } from '@/lib/confirm';
import { isAddress, send } from '@/lib/solana-deploy';
import { readToken, type ChainToken } from '@/lib/solana-token';
import { MOST_RAW, fromRaw, toRaw } from '@/lib/solana-types';
import { readTokenSettings, savePrice, saveSettings, type TokenSettings } from '@/lib/tokenSettings';
import { dollars, message, nrt, readNumber, treasuryApi, ui, when, type Treasury } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 8 })}`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-6)}`;

export default function AdminTokenConfig() {
  usePageTitle('Admin — Token Configuration');
  const { showToast } = useToastStore(), { connection } = useConnection(), { publicKey, signTransaction } = useWallet(), me = publicKey?.toBase58() ?? null;
  const [tab, setTab] = useState<'app' | 'chain'>('app'), [set, setSet] = useState<TokenSettings | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState('');
  const [chain, setChain] = useState<ChainToken | null>(null), [chainError, setChainError] = useState(''), [money, setMoney] = useState<Treasury | null>(null);
  const [price, setPrice] = useState(''), [mint, setMint] = useState(''), [amount, setAmount] = useState(''), [to, setTo] = useState(''), [uri, setUri] = useState(''), [say, setSay] = useState('');

  const load = useCallback(async () => {
    setBusy('load'); setError(''); setChainError('');
    try {
      const s = await readTokenSettings();
      setSet(s); setPrice(s.price ? String(s.price) : ''); setMint(s.mint);
      // An admin without the treasury area simply does not see these totals.
      treasuryApi.overview(30).then(setMoney, () => setMoney(null));
      if (s.mint) try { const c = await readToken(connection, s.mint); setChain(c); setUri(c.uri ?? s.uri); } catch (e) { setChain(null); setChainError(message(e)); } else setChain(null);
    } catch (e) { setError(message(e)); } finally { setBusy(''); }
  }, [connection]);
  useEffect(() => { void load(); }, [load]);

  const run = async (name: string, what: () => Promise<string>) => {
    setBusy(name);
    try { showToast(await what(), 'success'); await load(); } catch (e) { showToast(message(e), 'danger'); } finally { setBusy(''); setSay(''); }
  };
  const inApp = money && money.held.wallets + money.held.unclaimed + money.held.campaigns + money.held.trades + money.held.withdrawals;

  const changePrice = async () => {
    const next = readNumber(price), was = set?.price ?? 0;
    if (!next || next <= 0) return showToast('Write a price above zero.', 'warning');
    if (next === was) return showToast('This is already the price.', 'warning');
    const big = !was || next / was > 1.2 || next / was < 0.8;
    if (!(await confirmAction({
      title: 'Change the price of NRT?', message: 'It counts at once for buying NRT, cash withdrawals, checkout and every amount shown in dollars. Withdrawals already asked for keep their amount.',
      details: [['Now', was ? usd(was) : 'Not set'], ['New', usd(next)], ...(was ? [['Change', `${next > was ? '+' : ''}${Math.round((next / was - 1) * 100)}%`] as [string, string]] : []), ...(inApp ? [['All NRT in the app is then worth', dollars(inApp * next)] as [string, string]] : [])],
      confirmLabel: 'Change price', danger: big, ...(big && { typeToConfirm: 'PRICE' }),
    }))) return;
    await run('price', async () => { await savePrice(next); return 'The price is changed.'; });
  };
  const freeze = async () => {
    const stop = !set!.frozen;
    if (!(await confirmAction({ title: stop ? 'Freeze NRT?' : 'Let NRT move again?', message: stop ? 'Nobody can spend, trade or withdraw NRT in the app until you undo it. NRT that is already on Solana is not stopped.' : 'People can spend, trade and withdraw NRT again.', confirmLabel: stop ? 'Freeze NRT' : 'Undo freeze', danger: stop, ...(stop && { typeToConfirm: 'FREEZE' }) }))) return;
    await run('freeze', async () => { await saveSettings({ token_frozen: String(stop) }, 'emergency'); return stop ? 'NRT is frozen.' : 'NRT moves again.'; });
  };
  const changeMint = async () => {
    const next = mint.trim();
    setBusy('mint'); let found: ChainToken;
    try { found = await readToken(connection, next); } catch (e) { showToast(message(e), 'danger'); return; } finally { setBusy(''); }
    if (!(await confirmAction({ title: 'Pay with this token from now on?', message: 'Every withdrawal to Solana is then paid in this token. A wrong address means people get the wrong token.', details: [['Now', set?.mint ? short(set.mint) : 'Not set'], ['New', short(found.mint)], ['Name on Solana', found.name ?? 'No name'], ['Supply', found.supply]], confirmLabel: 'Use this token', danger: true, typeToConfirm: 'TOKEN' }))) return;
    await run('mint', async () => { await saveSettings({ nrt_mint_address: found.mint }); return 'The token address is changed.'; });
  };
  const makeMore = async () => {
    if (!chain || !publicKey || !signTransaction) return;
    const raw = toRaw(amount, chain.decimals), address = to.trim() || me!;
    if (!raw || raw <= 0n || raw > MOST_RAW) return showToast(`Write an amount with at most ${chain.decimals} decimals.`, 'warning');
    if (!isAddress(address)) return showToast('The address is not a Solana address.', 'warning');
    if (!(await confirmAction({ title: 'Make new NRT?', message: 'This cannot be undone. It makes every NRT that exists a smaller part of the whole.', details: [['New NRT', fromRaw(raw, chain.decimals)], ['Goes to', address === me ? 'Your wallet' : address], ['Supply now', chain.supply]], confirmLabel: 'Make NRT', danger: true, typeToConfirm: 'MINT' }))) return;
    await run('make', async () => {
      const owner = new PublicKey(address), m = new PublicKey(chain.mint), account = getAssociatedTokenAddressSync(m, owner, true, TOKEN_2022_PROGRAM_ID);
      await send(connection, [createAssociatedTokenAccountIdempotentInstruction(publicKey, account, owner, m, TOKEN_2022_PROGRAM_ID), createMintToInstruction(m, account, publicKey, raw, [], TOKEN_2022_PROGRAM_ID)], publicKey, signTransaction, setSay, 'make new NRT');
      setAmount(''); setTo(''); return `${fromRaw(raw, chain.decimals)} NRT made.`;
    });
  };
  const changeUri = async () => {
    if (!chain || !publicKey || !signTransaction) return;
    const next = uri.trim();
    if (!/^https:\/\/\S+\.\S+/.test(next)) return showToast('Write a full address that starts with https://', 'warning');
    if (!(await confirmAction({ title: 'Change the details link?', message: 'Wallets read the name, text and logo of NRT from this address.', details: [['Now', chain.uri ?? 'None'], ['New', next]], confirmLabel: 'Change link' }))) return;
    await run('uri', async () => {
      const m = new PublicKey(chain.mint), account = await connection.getAccountInfo(m);
      if (!account) throw new Error('Solana has no token at this address.');
      // A longer link makes the account bigger, and Solana wants a deposit for every byte.
      const more = Math.max(0, new TextEncoder().encode(next).length - new TextEncoder().encode(chain.uri ?? '').length), rent = Math.max(0, (await connection.getMinimumBalanceForRentExemption(account.data.length + more)) - account.lamports);
      await send(connection, [...(rent ? [SystemProgram.transfer({ fromPubkey: publicKey, toPubkey: m, lamports: rent })] : []), createUpdateFieldInstruction({ programId: TOKEN_2022_PROGRAM_ID, metadata: m, updateAuthority: publicKey, field: Field.Uri, value: next })], publicKey, signTransaction, setSay, 'change the details link');
      await saveSettings({ nrt_metadata_uri: next }); return 'The details link is changed.';
    });
  };
  const right = (who: string | null) => (who ? <span title={who} className="font-mono text-xs">{short(who)}{who === me && ' (you)'}</span> : 'Nobody, for good');
  const need = (who: string | null) => (!who ? 'Nobody has this right any more.' : !me ? 'Connect the wallet that has this right.' : who !== me ? `Only ${short(who)} may do this. You are connected with ${short(me)}.` : '');
  const next = readNumber(price);

  return (
    <div className="space-y-5">
      <PageHead title="Token configuration" sub="The price of NRT in the app, the emergency stop, and the token on Solana." busy={busy === 'load'} reload={load} />
      {error && <Note tone="bad">{error}</Note>}
      <Stats ready={!!set} items={[
        { label: 'Price', value: set?.price ? usd(set.price) : 'Not set', note: set?.priceSince ? `Since ${when(set.priceSince)}` : undefined }, { label: 'NRT in the app', value: inApp ? nrt(inApp) : '–', note: inApp && set?.price ? `Worth ${dollars(inApp * set.price)}` : 'Needs the treasury area' },
        { label: 'NRT on Solana', value: chain ? nrt(Number(chain.supply.replace(/,/g, ''))) : '–', note: chain ? 'All that was ever made' : chainError ? 'Solana gave no answer' : undefined }, { label: 'State', value: set?.frozen ? 'Frozen' : 'Moving', warn: set?.frozen, note: set?.frozen ? 'Nobody can spend it' : 'Working as normal' },
      ]} />
      <Tabs label="Token" on={tab} pick={setTab} items={[['app', 'In the app'], ['chain', 'On Solana']]} />
      {set && tab === 'app' && <div className="grid gap-4 lg:grid-cols-2 items-start">
        <section className={`${ui.card} p-5 space-y-4`}><div><h2 className="font-bold text-lg">Price of NRT</h2><p className="text-sm text-text-secondary mt-1">You set it by hand. It is used for buying, cash withdrawals, checkout and every dollar amount.</p></div>
          <label className="block"><span className={ui.label}>Dollars for 1 NRT</span><input className={ui.input} inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} /></label>
          {!!next && next !== set.price && <p className="text-sm">1,000 NRT would be worth <b>{dollars(next * 1000)}</b>{set.price ? <>, now {dollars(set.price * 1000)}</> : null}.</p>}
          <button className={ui.strong} disabled={!!busy || !next || next === set.price} onClick={changePrice}>{busy === 'price' ? 'Saving' : 'Change price'}</button>
        </section>
        <section className={`${ui.card} p-5 space-y-4`}><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-lg">Emergency stop</h2><p className="text-sm text-text-secondary mt-1">Stops all spending, trades and withdrawals of NRT in the app. Earning goes on.</p></div><Tag tone={set.frozen ? 'bad' : 'good'}>{set.frozen ? 'Frozen' : 'Moving'}</Tag></div>
          <button className={set.frozen ? ui.strong : ui.soft} disabled={!!busy} onClick={freeze}>{set.frozen ? <Play size={16} aria-hidden="true" /> : <Snowflake size={16} aria-hidden="true" />}{set.frozen ? 'Undo freeze' : 'Freeze NRT'}</button>
        </section>
        {money && <section className={`${ui.card} p-5 lg:col-span-2`}><h2 className="font-bold text-lg mb-3">Where the NRT in the app is</h2><Facts rows={[['In wallets', nrt(money.held.wallets)], ['Earned, not claimed', nrt(money.held.unclaimed)], ['In campaign budgets', nrt(money.held.campaigns)], ['Held in trades', nrt(money.held.trades)], ['In waiting withdrawals', nrt(money.held.withdrawals)], ['Reserve of the treasury', money.reserve ? nrt(money.reserve.nrt) : 'Not set']]} /><p className="text-sm text-text-secondary mt-3">These are numbers in the app. NRT moves to Solana only when a withdrawal is paid from the <Link className="font-bold text-accent-primary underline" to="/admin/config/treasury">treasury</Link>.</p></section>}
      </div>}
      {set && tab === 'chain' && <div className="space-y-4">
        {!set.mint ? <Note>No token is set. Make one under <Link className="font-bold underline" to="/admin/config/launch">Token launch</Link>, or write the address of an existing one below.</Note> : chainError ? <Note tone="bad">{chainError}</Note> : !chain ? <p className="text-sm text-text-secondary">Asking Solana</p> : <section className={`${ui.card} p-5`}><h2 className="font-bold text-lg mb-3">{chain.name ?? 'Token'} {chain.symbol && `(${chain.symbol})`}</h2><Facts rows={[
          ['Address', <a className="font-mono text-xs break-all underline" href={`https://explorer.solana.com/address/${chain.mint}`} target="_blank" rel="noopener noreferrer">{chain.mint}</a>, chain.mint], ['Supply', chain.supply], ['Decimals', String(chain.decimals)],
          ['Fee on each transfer', chain.fee ? `${chain.fee.percent}%, at most ${chain.fee.most} NRT` : 'None'], ['May make new NRT', right(chain.mintRight)], ['May freeze accounts', right(chain.freezeRight)], chain.fee && ['May change the fee', right(chain.fee.right)], chain.fee && ['May collect fees', right(chain.fee.collect)], ['May change name and logo', right(chain.detailsRight)],
        ].filter(Boolean) as [string, React.ReactNode][]} />{chain.mintRight && <p className="text-sm text-text-secondary mt-3">Somebody can still make new NRT. Do not promise a fixed supply while that is so.</p>}</section>}
        <section className={`${ui.card} p-5 space-y-3`}><div><h2 className="font-bold text-lg">Token address</h2><p className="text-sm text-text-secondary mt-1">Withdrawals to Solana are paid in this token.</p></div><label className="block"><span className={ui.label}>Address</span><input className={`${ui.input} font-mono`} spellCheck={false} value={mint} onChange={e => setMint(e.target.value)} /></label><button className={ui.soft} disabled={!!busy || !mint.trim() || mint.trim() === set.mint} onClick={changeMint}>{busy === 'mint' ? 'Checking' : 'Check and use'}</button></section>
        {chain && <>
          <section className={`${ui.card} p-5 flex flex-wrap items-center gap-3`}><div className="flex-1 min-w-56"><h2 className="font-bold text-lg">Your Solana wallet</h2><p className="text-sm text-text-secondary mt-1">The two actions below are signed in your own wallet. NetReward never sees its secret key.</p></div><WalletMultiButton />{say && <p role="status" className="w-full text-sm font-bold">{say}</p>}</section>
          <div className="grid gap-4 lg:grid-cols-2 items-start">
            <section className={`${ui.card} p-5 space-y-3`}><h2 className="font-bold text-lg">Make new NRT</h2>{need(chain.mintRight) && <Note tone="plain">{need(chain.mintRight)}</Note>}<label className="block"><span className={ui.label}>Amount</span><input className={ui.input} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label><label className="block"><span className={ui.label}>To this address (empty: your wallet)</span><input className={`${ui.input} font-mono`} spellCheck={false} value={to} onChange={e => setTo(e.target.value)} /></label><button className={ui.strong} disabled={!!busy || !!need(chain.mintRight) || !amount.trim()} onClick={makeMore}>{busy === 'make' ? 'Working' : 'Make NRT'}</button></section>
            <section className={`${ui.card} p-5 space-y-3`}><h2 className="font-bold text-lg">Name and logo in wallets</h2>{need(chain.detailsRight) && <Note tone="plain">{need(chain.detailsRight)}</Note>}<label className="block"><span className={ui.label}>Link to the details file</span><input className={ui.input} type="url" value={uri} onChange={e => setUri(e.target.value)} /></label><button className={ui.strong} disabled={!!busy || !!need(chain.detailsRight) || uri.trim() === (chain.uri ?? '')} onClick={changeUri}>{busy === 'uri' ? 'Working' : 'Change link'}</button></section>
          </div>
        </>}
      </div>}
    </div>
  );
}
