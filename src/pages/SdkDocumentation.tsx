import { motion } from 'framer-motion';
import { ChevronLeft, Terminal, Globe, Layers, Eye, EyeOff, Copy, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useSpStore } from '@/stores/useSpStore';
import { useIspStore } from '@/stores/useIspStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useStoreStore } from '@/stores/useStoreStore';
import { partnerDocs } from '@/lib/partnerReporting';

const ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/tracking`;

function Snippet({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative bg-[#0f172a] rounded-xl p-4 border border-glass-border/30 overflow-x-auto">
      <button title="Copy code" onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1800); }}
        className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/10 text-gray-300">{copied ? <Check size={14} /> : <Copy size={14} />}</button>
      <pre className="text-xs font-mono text-gray-300 leading-relaxed">{code}</pre>
    </div>
  );
}

function useDashboardKey() {
  const { role, active_role } = useAuthStore() as any;
  const { services } = useSpStore();
  const { networks } = useIspStore();
  const { services: storeServices } = useStoreStore();
  const kind = active_role || role;
  const isp = kind === 'isp';
  const own: { name: string; apiKey?: string }[] = isp ? networks : kind === 'store' ? storeServices : kind === 'sp' ? services : [];
  return { apiKey: own[0]?.apiKey || null, name: own[0]?.name, more: own.length > 1, isp };
}

function KeyDisplay({ label, value, masked = true }: { label: string; value: string | null; masked?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const display = value
    ? (masked && !visible ? value.slice(0, 12) + '••••••••••••••••' : value)
    : 'Not generated yet — create a service/network first';

  const copy = () => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="bg-bg-secondary border border-glass-border rounded-xl p-3">
      <p className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-1">{label}</p>
      <div className="flex items-center gap-2">
        <code className={`flex-1 text-xs font-mono break-all ${value ? 'text-accent-primary' : 'text-text-secondary italic'}`}>
          {display}
        </code>
        {value && (
          <div className="flex items-center gap-1 shrink-0">
            {masked && (
              <button
                onClick={() => setVisible(v => !v)}
                className="touch p-1.5 rounded-lg hover:bg-glass-border transition-colors text-text-secondary"
                title={visible ? 'Hide' : 'Reveal'}
              >
                {visible ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            )}
            <button
              onClick={copy}
              className="touch p-1.5 rounded-lg hover:bg-glass-border transition-colors text-text-secondary"
              title="Copy"
            >
              {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SdkDocumentation() {
  usePageTitle('SDK Docs');
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'overview' | 'server' | 'browser'>('overview');
  const { apiKey, name, more, isp } = useDashboardKey();
  const docs = partnerDocs(apiKey ?? 'YOUR_API_KEY', isp, ENDPOINT);

  return (
    <motion.div
      className="space-y-6 pb-24 p-4 pt-8 max-w-4xl mx-auto"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
    >
      <div className="flex items-center gap-3">
        <button aria-label="Back" onClick={() => navigate(-1)} className="p-2 bg-bg-secondary rounded-full hover:bg-glass-bg transition-colors">
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1 className="text-xl font-bold">Usage Reporting</h1>
          <p className="text-xs text-text-secondary">For service providers, networks and stores</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex bg-bg-secondary p-1 rounded-xl overflow-x-auto scrollbar-hide border border-glass-border">
        {[
          { id: 'overview', label: 'Overview', icon: Layers },
          { id: 'server', label: 'Your server', icon: Terminal },
          { id: 'browser', label: 'Web pages', icon: Globe },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 text-sm font-bold rounded-lg transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-accent-primary text-white shadow-lg shadow-accent-primary/20'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content Area */}
      <div className="glass rounded-2xl border border-glass-border p-6 min-h-[400px]">

        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold">How users earn from your service</h2>
              <ol className="list-decimal pl-5 mt-3 space-y-2 text-sm text-text-secondary leading-relaxed">
                <li>You create a signing secret on the {isp ? 'Edit Network page' : 'Edit Service page (stores: on the dashboard)'}. It is shown once and stays on your server.</li>
                <li>A user joins your campaign and gets a code in NetReward. They enter it on your site while signed in there.</li>
                <li>Your server swaps the code for a member ID and saves it with that user's account.</li>
                <li>Your server reports how much data the member used. NetReward pays them from your campaign budget.</li>
              </ol>
            </div>
            <div>
              <h3 className="text-sm font-bold mb-2">What a report is worth</h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                (bytes up + bytes down) ÷ 1,000,000,000 × your campaign's NRT per GB. That amount leaves your budget. By default the user gets 85%, and the rest is
                set aside as service provider (10%) and network (5%) cashback. When the budget runs out, the campaign ends.
              </p>
            </div>
            <KeyDisplay label={name ? `API key of ${name}` : 'API key'} value={apiKey} />
            {more && <p className="text-xs text-text-secondary">Each {isp ? 'network' : 'service'} has its own key and secret. The examples use the key of {name}.</p>}
          </div>
        )}

        {activeTab === 'server' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold mb-2">1. Sign your requests</h2>
              <Snippet code={docs.server} />
              <p className="text-xs text-text-secondary mt-2">Sign each request when you send it: a timestamp more than 5 minutes off is refused.</p>
            </div>
            <div><h2 className="text-xl font-bold mb-2">2. Connect a member</h2><p className="text-sm text-text-secondary mb-3">Users connect with one tap. Save the address of this page as your connect address, on the Edit page of your {isp ? 'network' : 'service'}.</p><Snippet code={docs.connect} /><p className="text-sm text-text-secondary my-3">Or with a code they type in:</p><Snippet code={docs.link} /></div>
            <div><h2 className="text-xl font-bold mb-2">3. Report usage</h2><Snippet code={docs.report} /></div>
          </div>
        )}

        {activeTab === 'browser' && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold">Let web pages measure usage</h2>
            {isp ? (
              <p className="text-sm text-text-secondary">Networks report from their own server only.</p>
            ) : (
              <>
                <p className="text-sm text-text-secondary leading-relaxed">
                  First turn on "Let web pages measure usage" next to your signing secret and choose a daily limit. Your server then gives the page a pass for one member.
                  A pass lasts 15 minutes and the script asks for a new one by itself. The secret never goes to the page.
                </p>
                <Snippet code={docs.pass} />
                <p className="text-xs text-text-secondary">data-category can be streaming, gaming, social, browsing, ecommerce, ai, cloud or other. For games, add data-gaming-platform.</p>
              </>
            )}
          </div>
        )}
      </div>

    </motion.div>
  );
}
