import { confirmAction } from '@/lib/confirm';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, Copy, Loader2 } from 'lucide-react';
import { createSigningSecret, getReportingSettings, setBrowserReporting, type ReportingSettings } from '@/lib/partnerReporting';
import type { ProviderKeyKind } from '@/lib/providerKeys';
import { useToastStore } from '@/stores/useToastStore';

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

  const load = useCallback(async () => {
    try {
      const s = await getReportingSettings(kind, id);
      setSettings(s);
      setEnabled(s.browser_enabled);
      setDailyMb(String(s.browser_daily_mb));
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
              <p className="text-[10px] font-bold text-text-secondary uppercase tracking-widest mb-1.5">Signing Secret</p>
              {secret ? (
                <div className="space-y-2">
                  <div className="flex items-start gap-2 bg-bg-primary/50 border border-glass-border rounded-lg px-3 py-2">
                    <code className="flex-1 text-[11px] font-mono text-text-primary break-all">{secret}</code>
                    <button type="button" onClick={copy} title="Copy secret" className="text-accent-primary shrink-0">{copied ? <Check size={14} /> : <Copy size={14} />}</button>
                  </div>
                  <p className="text-[11px] text-amber-500">Copy it now. It won't be shown again. Keep it on your server, never in a web page or app.</p>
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

            {kind === 'service' && settings.has_secret && (
              <div className="border-t border-glass-border pt-4 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} className="mt-0.5 accent-[var(--accent-primary)]" />
                  <span>
                    <span className="block text-xs font-bold text-text-primary">Let web pages measure usage</span>
                    <span className="block text-[11px] text-text-secondary mt-0.5">Easier to set up, but a user can inflate numbers measured in their own browser. The limit below caps that.</span>
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <input type="number" min={1} max={100000} aria-label="Daily limit in MB" value={dailyMb} onChange={e => setDailyMb(e.target.value)}
                    className="w-28 bg-bg-secondary border border-glass-border rounded-xl px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent-primary" />
                  <span className="text-xs text-text-secondary">MB per user per day</span>
                  <button type="button" onClick={saveBrowser} disabled={busy || (enabled === settings.browser_enabled && Number(dailyMb) === settings.browser_daily_mb)}
                    className="ml-auto px-4 py-2 rounded-xl bg-accent-primary text-primary-foreground text-xs font-bold disabled:opacity-50">Save limit</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
