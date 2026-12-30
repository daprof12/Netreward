import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, Check, Copy } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { t } from '@/lib/i18n';
import { paymentDocs } from '@/lib/paymentDocs';

const ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/checkout-sessions`;

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(children); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the text can still be selected */ }
  };
  return (
    <div className="relative bg-[#0f172a] rounded-xl p-4 pe-12 border border-glass-border/30 overflow-x-auto">
      <button onClick={copy} title="Copy" className="absolute top-0 end-0 p-3.5 text-gray-400 hover:text-white touch">{copied ? <Check size={14} /> : <Copy size={14} />}</button>
      <pre className="text-xs font-mono text-gray-300 leading-relaxed">{children}</pre>
    </div>
  );
}

function Words({ children }: { children: string }) {
  return <>{t(children).split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((w, i) => (w[0] === '`' ? <code key={i}>{w.slice(1, -1)}</code> : w.startsWith('**') ? <b key={i}>{w.slice(2, -2)}</b> : w))}</>;
}

export default function PaymentApiDocumentation() {
  usePageTitle('Accept NRT payments');
  const navigate = useNavigate();
  const p = 'text-sm text-text-secondary leading-relaxed';
  return (
    <div className="space-y-6 pb-24 p-4 pt-8 max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label="Back" className="p-3 bg-bg-secondary rounded-full"><ChevronLeft size={20} /></button>
        <div>
          <h1 className="text-xl font-bold">Accept NRT payments</h1>
          <p className="text-xs text-text-secondary">Your server asks for a payment, your customer pays on NetReward.</p>
        </div>
      </div>
      <div className="glass rounded-2xl border border-glass-border p-6 space-y-8">
        {paymentDocs(ENDPOINT).map(({ title, parts }) => (
          <section key={title} className="space-y-3">
            <h2 className="text-lg font-bold">{title}</h2>
            {parts.map((x, i) => 'code' in x ? <Code key={i}>{x.code}</Code>
              : 'warning' in x ? <p key={i} className="text-sm text-yellow-600 bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-3"><Words>{x.warning}</Words></p>
              : 'list' in x ? <ul key={i} className="text-sm text-text-secondary leading-relaxed list-disc ps-5 space-y-1">{x.list.map((l) => <li key={l}><Words>{l}</Words></li>)}</ul>
              : <p key={i} className={p}><Words>{x.text}</Words></p>)}
          </section>
        ))}
        <p className={p}>To reward usage of your service, see <Link to="/documentation/sdk" className="text-accent-primary font-bold">usage reporting</Link>.</p>
      </div>
    </div>
  );
}
