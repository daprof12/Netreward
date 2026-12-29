import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { confirmAction } from '@/lib/confirm';
import { useToastStore } from '@/stores/useToastStore';

/** Shows a service's API key, with copy and replace. `onReplace` makes the new key and stores it. */
export default function ApiKeyCard({ apiKey, onReplace }: { apiKey?: string; onReplace: () => Promise<unknown> }) {
  const { showToast } = useToastStore();
  const [copied, setCopied] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(apiKey || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy the key', 'danger');
    }
  };

  const replace = async () => {
    if (!(await confirmAction({ title: 'Create a new API key?', message: 'Any key you use now stops working right away, so update every app and website that uses it.', confirmLabel: 'Create key', danger: true }))) return;
    setIsReplacing(true);
    try {
      await onReplace();
      showToast('New API key created', 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not replace the key', 'danger');
    } finally {
      setIsReplacing(false);
    }
  };

  return (
    <section className="space-y-4 pt-4 border-t border-glass-border">
      <div>
        <h3 className="text-sm font-bold text-text-primary mb-1">API Key</h3>
        <p className="text-xs text-text-secondary font-medium">Names your service in usage reports and payment checkout.</p>
      </div>
      <div className="glass rounded-2xl border border-glass-border p-5 bg-bg-secondary/30">
        <div className="flex items-center gap-2 bg-bg-primary/50 border border-glass-border rounded-lg pl-3 pr-1 py-1">
          <code className="flex-1 py-1 text-[11px] font-mono text-text-primary break-all">{apiKey || 'No key yet'}</code>
          {apiKey && (
            <button type="button" onClick={copy} aria-label={copied ? 'Copied' : 'Copy API key'} className="w-9 h-9 shrink-0 flex items-center justify-center rounded-lg text-accent-primary hover:bg-bg-secondary transition-colors">
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          )}
        </div>
        <button type="button" onClick={replace} disabled={isReplacing} className="mt-2 py-1 text-xs font-bold text-accent-primary disabled:opacity-50">
          {isReplacing ? 'Replacing…' : 'Replace key'}
        </button>
      </div>
    </section>
  );
}
