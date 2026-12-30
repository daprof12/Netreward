import { useEffect, useState, type FormEvent } from 'react';
import { Copy, Loader2, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import QrImage from '@/components/ui/QrImage';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { useAdminAccess } from '@/stores/useAdminAccess';
import { useToastStore } from '@/stores/useToastStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';

/** The second step when an admin signs in: a 6-digit code from an authenticator app. The database refuses everything without it (script 47). */
const strong = 'btn btn-primary w-full', quiet = 'min-h-11 w-full text-sm font-bold text-text-secondary hover:text-text-primary';
const said = (e: { code?: string; message?: string }) =>
  e.code === 'mfa_verification_failed' || /invalid totp/i.test(e.message ?? '') ? 'This code is not right. Codes change every 30 seconds, so use the newest one.'
    : e.code === 'over_request_rate_limit' ? 'Too many tries. Wait a minute, then try again.' : e.message || 'That did not work. Try again.';

function CodeForm({ factorId, button, onDone }: { factorId: string; button: string; onDone: () => void | Promise<void> }) {
  const [code, setCode] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const send = async (value: string) => {
    if (busy) return;
    setBusy(true); setError('');
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: value });
    if (e) { setError(said(e)); setCode(''); } else await onDone();
    setBusy(false);
  };
  return (
    <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); void send(code); }}>
      <label className="field-label" htmlFor="second-code">6-digit code</label>
      <Input id="second-code" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} disabled={busy} aria-invalid={!!error} aria-describedby={error ? 'second-error' : undefined}
        onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); setError(''); if (v.length === 6) void send(v); }}
        className="text-center text-2xl font-bold tracking-[0.4em] tabular-nums" />
      {error && <p id="second-error" role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      <button className={strong} disabled={busy || code.length < 6}>{busy && <Loader2 size={16} className="animate-spin" />}{button}</button>
    </form>
  );
}

/** Adds an authenticator app. `onOff`: called when the server does not allow it, so nobody is locked out by a setting. */
export function AddAuthenticator({ onDone, onOff }: { onDone: () => void | Promise<void>; onOff?: () => void }) {
  const [app, setApp] = useState<{ id: string; uri: string; secret: string } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const { showToast } = useToastStore();
  const start = async () => {
    setBusy(true); setError('');
    // One that was started earlier and never finished is of no use any more.
    const { data } = await supabase.auth.mfa.listFactors();
    for (const f of data?.all ?? []) if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
    const r = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'NetReward', friendlyName: `Added ${new Date().toISOString().slice(0, 19).replace('T', ' ')}` });
    setBusy(false);
    if (r.error) { if (r.error.code === 'mfa_totp_enroll_not_enabled') onOff?.(); setError(r.error.code === 'mfa_totp_enroll_not_enabled' ? 'Authenticator apps are switched off in Supabase: Authentication, Multi-Factor.' : said(r.error)); return; }
    setApp({ id: r.data.id, uri: r.data.totp.uri, secret: r.data.totp.secret });
  };
  if (!app) return <div className="space-y-3">{error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}<button type="button" className={strong} disabled={busy} onClick={() => void start()}>{busy && <Loader2 size={16} className="animate-spin" />}Show the code to scan</button></div>;
  return (
    <div className="space-y-5">
      <ol className="list-decimal space-y-2 pl-5 text-left text-sm">
        <li>Install <b>Google Authenticator</b> on your phone and open it.</li>
        <li>In that app, tap <b>+</b>, then <b>Scan a QR code</b>.</li>
        <li>Point it at the picture below, then type the 6 digits it shows.</li>
      </ol>
      <p className="rounded-xl bg-bg-secondary p-3 text-left text-sm"><b>Don't use the phone's normal camera.</b> It only shows a text that starts with otpauth://. Never share that text: it holds your secret key.</p>
      <div className="mx-auto w-fit rounded-2xl bg-white p-3"><QrImage value={app.uri} label="Scan this inside your authenticator app" className="h-56 w-56" /></div>
      <div className="text-left">
        <p className="text-sm font-bold">Setting it up on this phone?</p>
        <a href={app.uri} className="btn btn-secondary mt-2 w-full md:hidden"><Smartphone size={16} />Open my authenticator app</a>
        <p className="mt-2 text-sm text-text-secondary">Or tap + in the app, choose <b>Enter a setup key</b>, write NetReward as the account and paste this key. Leave it on Time based.</p>
        <div className="mt-1 flex items-center gap-1 rounded-xl border border-glass-border bg-bg-secondary pl-3">
          <code className="min-w-0 flex-1 break-all py-2 text-sm">{app.secret}</code>
          <button type="button" aria-label="Copy the key" className="grid h-11 w-11 shrink-0 place-items-center text-text-secondary hover:text-text-primary" onClick={() => navigator.clipboard.writeText(app.secret).then(() => showToast('Copied.', 'success'), () => showToast('Copying did not work. Select the key yourself.', 'danger'))}><Copy size={16} /></button>
        </div>
      </div>
      <CodeForm factorId={app.id} button="Finish" onDone={onDone} />
    </div>
  );
}

/** Shown instead of the admin area until the second step is done. */
export function SecondStepGate({ step, onSignOut }: { step: 'missing' | 'waiting'; onSignOut: () => void }) {
  const load = useAdminAccess((s) => s.load), skip = useAdminAccess((s) => s.skip);
  const [apps, setApps] = useState<{ id: string }[] | null>(null), [pick, setPick] = useState(0), [failed, setFailed] = useState(false), [off, setOff] = useState(false);
  const read = async () => { setFailed(false); const { data, error } = await supabase.auth.mfa.listFactors(); if (error) setFailed(true); else setApps(data.totp); };
  useEffect(() => { if (step === 'waiting') void read(); }, [step]);
  const current = apps?.[pick % (apps.length || 1)];
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg-primary p-4 text-text-primary">
      <div className="w-full max-w-sm rounded-2xl border border-glass-border bg-bg-card p-6 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-primary text-white"><ShieldCheck size={26} /></span>
        <h1 className="mt-4 text-xl font-black">{step === 'missing' ? 'Protect your admin account' : 'Enter your code'}</h1>
        <p className="mb-5 mt-1 text-sm text-text-secondary">{step === 'missing'
          ? 'From now on you sign in with your password and a code from your phone. You need an authenticator app, such as Google Authenticator. Press the button and follow the steps.'
          : 'Open the authenticator app on your phone and type the code for NetReward.'}</p>
        {step === 'missing' ? <AddAuthenticator onDone={load} onOff={() => setOff(true)} />
          : failed ? <button className={strong} onClick={() => void read()}>It did not load. Try again</button>
          : current ? <CodeForm key={current.id} factorId={current.id} button="Open the admin area" onDone={load} />
          : <Loader2 className="mx-auto animate-spin text-text-secondary" aria-label="Loading" />}
        <div className="mt-3">
          {off && <button className={quiet} onClick={skip}>Go on without it for now</button>}
          {step === 'waiting' && (apps?.length ?? 0) > 1 && <button className={quiet} onClick={() => setPick(pick + 1)}>Use my other authenticator ({(pick % apps!.length) + 1} of {apps!.length} now)</button>}
          <button className={quiet} onClick={onSignOut}>Sign out</button>
        </div>
        {step === 'waiting' && <p className="mt-2 text-xs text-text-secondary">Lost your phone? An Owner can reset this in Admin roles.</p>}
      </div>
    </main>
  );
}

/** On the profile page: the authenticator apps of this admin. The last one cannot be removed. */
export function MyAuthenticators({ className }: { className: string }) {
  const [apps, setApps] = useState<{ id: string; created_at: string }[] | null>(null), [adding, setAdding] = useState(false), [failed, setFailed] = useState(false);
  const { showToast } = useToastStore(), load = useAdminAccess((s) => s.load);
  const read = async () => { const { data, error } = await supabase.auth.mfa.listFactors(); setFailed(!!error); if (data) setApps(data.totp); };
  useEffect(() => { void read(); }, []);
  const remove = async (id: string) => {
    if (!(await confirmAction({ title: 'Remove this authenticator?', message: 'Its codes stop working. You sign in with the other one.', confirmLabel: 'Remove', danger: true }))) return;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    showToast(error ? said(error) : 'The authenticator is removed.', error ? 'danger' : 'success'); void read();
  };
  return (
    <section className={className} aria-labelledby="second-title">
      <h2 id="second-title" className="flex items-center gap-2 font-bold"><ShieldCheck size={17} />Second sign-in step</h2>
      <p className="mt-1 text-sm text-text-secondary">A code from your authenticator app. Add one on a second device, so a lost phone does not lock you out.</p>
      {failed && !apps && <button className="mt-3 min-h-10 text-sm font-bold underline" onClick={() => void read()}>It did not load. Try again</button>}
      <ul className="mt-3 divide-y divide-glass-border">
        {apps?.map((f, i) => <li key={f.id} className="flex min-h-12 items-center gap-3 text-sm"><span className="flex-1">Authenticator {i + 1}<span className="block text-xs text-text-secondary">Added {new Date(f.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span></span>
          {apps.length > 1 && <button aria-label={`Remove authenticator ${i + 1}`} className="grid h-11 w-11 place-items-center rounded-xl text-red-600 hover:bg-red-500/10 dark:text-red-400" onClick={() => void remove(f.id)}><Trash2 size={17} /></button>}</li>)}
      </ul>
      {adding ? <div className="mt-4 max-w-sm"><AddAuthenticator onDone={async () => { setAdding(false); await read(); await load(); showToast('The authenticator is added.', 'success'); }} /><button className={quiet} onClick={() => setAdding(false)}>Cancel</button></div>
        : apps && <Button variant="secondary" className="mt-3" onClick={() => setAdding(true)}>{apps.length ? 'Add another' : 'Set it up'}</Button>}
    </section>
  );
}
