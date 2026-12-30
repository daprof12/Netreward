import { confirmAction } from '@/lib/confirm';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, Copy, Loader2 } from 'lucide-react';
import { createSigningSecret, getReportingSettings, setBrowserReporting, setConnectUrl, setPartnerUse, type ReportingSettings } from '@/lib/partnerReporting';
import type { ProviderKeyKind } from '@/lib/providerKeys';
import { useToastStore } from '@/stores/useToastStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';

/** Where a service or network owner sets up usage reports from their own server. */
export default function UsageReportingCard({ kind, id }: { kind: ProviderKeyKind; id: string }) {
  const { showToast } = useToastStore();
  const [settings, setSettings] = useState<ReportingSettings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [dailyMb, setDailyMb] = useState('2000');
  const [connect, setConnect] = useState('');

  const load = useCallback(async () => {
    try {
      const s = await getReportingSettings(kind, id);
      setSettings(s);
      setEnabled(s.browser_enabled);
      setDailyMb(String(s.browser_daily_mb));
      setConnect(s.connect_url ?? '');
      setLoadError('');
    } catch (e: any) {
      setLoadError(e.message);
    }
  }, [kind, id]);
  useEffect(() => { setSecret(''); load(); }, [load]);

  const newSecret = async () => {
    if (settings?.has_secret && !(await confirmAction({ title: 'Create a new signing secret?', message: 'The one you use now stops working right away, so your server must be updated.', confirmLabel: 'Create secret', danger: true }))) return;
    setBusy(true);
    try {
      setSecret(await createSigningSecret(kind, id));
      await load();
    } catch (e: any) {
      showToast(e.message || 'Could not create the secret', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const saveBrowser = async () => {
    setBusy(true);
    try {
      await setBrowserReporting(id, enabled, Number(dailyMb));
      await load();
      showToast('Browser reporting saved', 'success');
    } catch (e: any) {
      showToast(e.message || 'Could not save', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    try { await work(); await load(); showToast(done, 'success'); } catch (e: any) { showToast(e.message || 'Could not save', 'danger'); } finally { setBusy(false); }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy. Select the text and copy it yourself.', 'warning');
    }
  };

  return (
    <div className="space-y-4 pt-4 border-t border-glass-border">
      <div>
        <h3 className="text-sm font-bold text-text-primary mb-1">Usage Reporting</h3>
        <p className="text-xs text-text-secondary">
          Your server signs its usage reports with this secret. <Link to="/documentation/sdk" className="text-accent-primary font-bold">How it works</Link>
        </p>
      </div>
      <div className="glass rounded-2xl border border-glass-border p-5 space-y-4">
        {loadError ? (
          <p className="text-xs text-red-500 flex items-center gap-1.5"><AlertCircle size={14} /> {loadError}</p>
        ) : !settings ? (
          <Loader2 size={18} className="animate-spin text-text-secondary" />
        ) : (
          <>
            <div>
              <p className="text-xs font-bold text-text-secondary uppercase tracking-widest mb-1.5">Signing Secret</p>
              {secret ? (
                <div className="space-y-2">
                  <div className="flex items-start gap-2 bg-bg-primary/50 border border-glass-border rounded-lg px-3 py-2">
                    <code className="flex-1 text-xs font-mono text-text-primary break-all">{secret}</code>
                    <button type="button" onClick={copy} title="Copy secret" className="text-accent-primary shrink-0">{copied ? <Check size={14} /> : <Copy size={14} />}</button>
                  </div>
                  <p className="text-xs text-amber-500">Copy it now. It won't be shown again. Keep it on your server, never in a web page or app.</p>
                </div>
              ) : (
                <p className="text-xs text-text-primary">
                  {settings.has_secret ? `Created ${new Date(settings.secret_created_at!).toLocaleDateString()}` : 'None yet. Usage reports are refused until you create one.'}
                </p>
              )}
              <button type="button" onClick={newSecret} disabled={busy} className="mt-3 text-xs font-bold text-accent-primary disabled:opacity-50">
                {settings.has_secret ? 'Replace secret' : 'Create secret'}
              </button>
            </div>

            <p className="text-xs text-text-secondary border-t border-glass-border pt-4">Linked members: <strong className="text-text-primary">{settings.members}</strong></p>

            {settings.has_secret && (
              <div className="border-t border-glass-border pt-4 space-y-2">
                <label htmlFor={`connect-${id}`} className="field-label">Connect address</label>
                <p className="text-xs text-text-secondary">The page on your site that connects a user's account. With it, users tap Authenticate and are done. Without it, they have to type a code.</p>
                <div className="flex gap-2">
                  <Input id={`connect-${id}`} type="url" value={connect} onChange={e => setConnect(e.target.value)} placeholder="https://your-site.com/connect-netreward"
                    className="flex-1 min-w-0" />
                  <Button type="button" disabled={busy || connect.trim() === (settings.connect_url ?? '')} onClick={() => run(() => setConnectUrl(kind, id, connect.trim()), 'Connect address saved')}>Save address</Button>
                </div>
                <p className="text-xs text-text-secondary">Your {kind} ID: <code className="font-mono text-text-primary select-all break-all">{id}</code></p>
              </div>
            )}

            {kind === 'network' && (
              <label className="flex items-start gap-3 cursor-pointer border-t border-glass-border pt-4">
                <input type="checkbox" checked={settings.accept_partner_use} disabled={busy} className="mt-0.5 accent-[var(--accent-primary)]"
                  onChange={e => { const on = e.target.checked; void run(() => setPartnerUse(id, on), on ? 'Partner services count' : 'Partner services no longer count'); }} />
                <span>
                  <span className="block text-xs font-bold text-text-primary">Also reward use that partner services report</span>
                  <span className="block text-xs text-text-secondary mt-0.5">When your customer uses a partner's app or site on your network, on any of their devices, it counts for your campaign. NetReward checks that they really are on your network. Data you report yourself is never paid twice.</span>
                </span>
              </label>
            )}

            {kind === 'service' && settings.has_secret && (
              <div className="border-t border-glass-border pt-4 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} className="mt-0.5 accent-[var(--accent-primary)]" />
                  <span>
                    <span className="block text-xs font-bold text-text-primary">Let web pages measure usage</span>
                    <span className="block text-xs text-text-secondary mt-0.5">Easier to set up, but a user can inflate numbers measured in their own browser. The limit below caps that.</span>
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <Input type="number" min={1} max={100000} aria-label="Daily limit in MB" value={dailyMb} onChange={e => setDailyMb(e.target.value)}
                    className="w-28" />
                  <span className="text-xs text-text-secondary">MB per user per day</span>
                  <Button type="button" onClick={saveBrowser} disabled={busy || (enabled === settings.browser_enabled && Number(dailyMb) === settings.browser_daily_mb)}
                    className="ml-auto">Save limit</Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
