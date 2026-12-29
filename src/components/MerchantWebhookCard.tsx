import { confirmAction } from '@/lib/confirm';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, Copy, Loader2, RefreshCw } from 'lucide-react';
import { createWebhookSecret, getMerchantWebhook, sendTestWebhook, setMerchantWebhook, type MerchantWebhook, type WebhookDelivery } from '@/lib/merchantWebhooks';
import type { ProviderKeyKind } from '@/lib/providerKeys';
import { useToastStore } from '@/stores/useToastStore';

const time = (t: string) => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });

function result(d: WebhookDelivery) {
  if (d.status === 'delivered') return 'Delivered';
  if (d.status === 'failed') return `Failed. ${d.error ?? ''}`;
  if (!d.error) return 'Waiting to be sent';
  return `${d.error}. Trying again ${d.next_attempt_at ? `at ${time(d.next_attempt_at)}` : 'soon'}`.replace('..', '.');
}

/** Where a service or network owner chooses the address on their server that hears about payments. */
export default function MerchantWebhookCard({ kind, id }: { kind: ProviderKeyKind; id: string }) {
  const { showToast } = useToastStore();
  const [webhook, setWebhook] = useState<MerchantWebhook | null>(null);
  const [loadError, setLoadError] = useState('');
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<'' | 'save' | 'secret' | 'test' | 'refresh'>('');
  const current = useRef('');

  const load = useCallback(async () => {
    const w = await getMerchantWebhook(kind, id);
    if (current.current === id) { setWebhook(w); setLoadError(''); }
    return w;
  }, [kind, id]);

  useEffect(() => {
    current.current = id;
    setSecret('');
    setWebhook(null);
    load().then(w => { if (current.current === id) setUrl(w.url ?? ''); }).catch((e: any) => setLoadError(e.message));
    return () => { current.current = ''; };
  }, [id, load]);

  const run = async (name: typeof busy, work: () => Promise<void>) => {
    setBusy(name);
    try { await work(); } catch (e: any) { showToast(e.message || 'Something went wrong', 'danger'); } finally { setBusy(''); }
  };

  const save = async () => {
    const next = url.trim();
    if (!next && !(await confirmAction({ title: 'Remove this address?', message: 'Its signing secret and delivery log are deleted, and your server is no longer told about payments.', confirmLabel: 'Remove', danger: true }))) return;
    run('save', async () => {
      const made = await setMerchantWebhook(kind, id, next);
      if (made || !next) setSecret(made ?? '');
      setUrl((await load()).url ?? '');
      showToast(next ? 'Payment address saved' : 'Payment address removed', 'success');
    });
  };

  const replaceSecret = async () => {
    if (!(await confirmAction({ title: 'Create a new signing secret?', message: 'The one you use now stops working right away, so your server must be updated.', confirmLabel: 'Create secret', danger: true }))) return;
    run('secret', async () => { setSecret(await createWebhookSecret(kind, id)); await load(); });
  };

  const test = () => run('test', async () => {
    const testId = await sendTestWebhook(kind, id);
    for (let i = 0; i < 15 && current.current === id; i++) {
      await new Promise(done => setTimeout(done, 1000));
      const sent = (await load()).deliveries.find(d => d.id === testId);
      if (sent && sent.status !== 'pending') {
        showToast(sent.status === 'delivered' ? 'Your server received the test' : `The test failed. ${sent.error ?? ''}`, sent.status === 'delivered' ? 'success' : 'danger');
        return;
      }
    }
    if (current.current === id) showToast('The test is still waiting. Look at the log below in a minute.', 'warning');
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy. Select the text and copy it yourself.', 'warning');
    }
  };

  const saved = webhook?.url ?? '';
  return (
    <div className="space-y-4 pt-4 border-t border-glass-border">
      <div>
        <h3 className="text-sm font-bold text-text-primary mb-1">Payment Messages</h3>
        <p className="text-xs text-text-secondary">
          NetReward tells your server when a customer has paid. <Link to="/documentation/payment" className="text-accent-primary font-bold">How it works</Link>
        </p>
      </div>
      <div className="glass rounded-2xl border border-glass-border p-5 space-y-4">
        {loadError ? (
          <p className="text-xs text-red-500 flex items-center gap-1.5"><AlertCircle size={14} /> {loadError}</p>
        ) : !webhook ? (
          <Loader2 size={18} className="animate-spin text-text-secondary" />
        ) : (
          <>
            <div>
              <label htmlFor="webhook-url" className="text-[10px] font-bold text-text-secondary uppercase tracking-widest mb-1.5 block">Address on your server</label>
              <div className="flex gap-2">
                <input id="webhook-url" type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://your-site.com/netreward"
                  className="flex-1 min-w-0 bg-bg-secondary border border-glass-border rounded-xl px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent-primary" />
                <button type="button" onClick={save} disabled={!!busy || url.trim() === saved}
                  className="px-4 py-2 rounded-xl bg-accent-primary text-primary-foreground text-xs font-bold disabled:opacity-50">{busy === 'save' ? 'Saving…' : 'Save address'}</button>
              </div>
            </div>

            {saved && (
              <>
                <div className="border-t border-glass-border pt-4">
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
                    <p className="text-xs text-text-primary">Created {new Date(webhook.secret_created_at!).toLocaleDateString()}</p>
                  )}
                  <button type="button" onClick={replaceSecret} disabled={!!busy} className="mt-3 text-xs font-bold text-accent-primary disabled:opacity-50">Replace secret</button>
                </div>

                <div className="border-t border-glass-border pt-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold text-text-secondary uppercase tracking-widest">Last messages</p>
                    <div className="flex items-center gap-3">
                      <button type="button" title="Refresh" onClick={() => run('refresh', async () => { await load(); })} disabled={!!busy} className="text-text-secondary disabled:opacity-50">
                        <RefreshCw size={14} className={busy === 'refresh' ? 'animate-spin' : ''} />
                      </button>
                      <button type="button" onClick={test} disabled={!!busy || url.trim() !== saved} className="text-xs font-bold text-accent-primary disabled:opacity-50">
                        {busy === 'test' ? 'Sending…' : 'Send test'}
                      </button>
                    </div>
                  </div>
                  {webhook.deliveries.length === 0 ? (
                    <p className="text-xs text-text-secondary">Nothing sent yet. Send a test to check your server.</p>
                  ) : (
                    <ul className="space-y-2 max-h-64 overflow-y-auto">
                      {webhook.deliveries.map(d => (
                        <li key={d.id} className="text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="font-bold text-text-primary truncate">{d.session_id ? `Payment ${d.session_id.slice(0, 8)}` : 'Test'}</span>
                            <span className="text-text-secondary shrink-0">{time(d.created_at)}</span>
                          </div>
                          <p className={d.status === 'delivered' ? 'text-emerald-500' : d.status === 'failed' ? 'text-red-500' : 'text-amber-500'}>
                            {result(d)}{d.attempts > 1 && ` (${d.attempts} tries)`}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
