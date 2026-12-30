import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, LifeBuoy } from 'lucide-react';
import { guides, type Guide } from '@/lib/guides';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePageTitle } from '@/hooks/usePageTitle';

/** Guides per account type. Also readable without an account, so the buttons into the app only show to signed-in people. */
export default function Guides() {
  usePageTitle('Guides');
  const navigate = useNavigate();
  const { user, role, active_role } = useAuthStore();
  const [params, setParams] = useSearchParams();
  const mine = (role as string) === 'admin' ? 'admin' : ((active_role || role || 'user') as string);
  const shown = guides.filter((g) => g.id !== 'admin' || mine === 'admin');
  const guide: Guide = shown.find((g) => g.id === (params.get('for') ?? mine)) ?? shown[0];

  return (
    <div className="p-4 pt-8 pb-24 max-w-3xl mx-auto space-y-6 text-text-primary">
      <header className="flex items-center gap-3">
        <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Back" className="p-3 bg-bg-secondary rounded-full"><ChevronLeft size={20} /></button>
        <div><h1 className="text-xl font-bold">Guides</h1><p className="text-sm text-text-secondary">{guide.intro}</p></div>
      </header>

      <nav aria-label="Account type" className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4">
        {shown.map((g) => (
          <button key={g.id} type="button" aria-pressed={g.id === guide.id} onClick={() => setParams({ for: g.id }, { replace: true })}
            className={`shrink-0 min-h-11 px-4 rounded-full text-sm font-semibold border transition-colors ${g.id === guide.id ? 'bg-accent-primary text-white border-transparent' : 'bg-bg-card border-glass-border text-text-secondary'}`}>{g.name}</button>
        ))}
      </nav>

      <div key={guide.id} className="page-in space-y-3">
        {guide.sections.map((s, i) => (
          <details key={s.title} open={i === 0} className="group glass rounded-2xl">
            <summary className="flex items-center justify-between gap-3 p-4 min-h-14 cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
              <h2 className="text-base">{s.title}</h2><ChevronDown size={18} aria-hidden className="text-text-secondary shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-5 space-y-4 text-sm text-text-secondary leading-relaxed">
              {s.text && [s.text].flat().map((x) => <p key={x}>{x}</p>)}
              {s.steps && <ol className="list-decimal ps-5 space-y-2 marker:font-semibold marker:text-accent-primary">{s.steps.map((step) => <li key={step} className="ps-1">{step}</li>)}</ol>}
              {s.to && (user || s.to.startsWith('/documentation')) && guide.id !== 'admin' && <Link to={s.to} className="btn btn-secondary inline-flex">{s.button} <ChevronRight size={16} /></Link>}
            </div>
          </details>
        ))}
      </div>

      <section className="glass rounded-2xl p-5 space-y-2">
        <h2 className="font-semibold">For developers</h2>
        <div className="flex flex-wrap gap-2">
          <Link to="/documentation/payment" className="btn btn-secondary">Payment API</Link>
          <Link to="/documentation/sdk" className="btn btn-secondary">Usage reporting</Link>
        </div>
      </section>
      {user && mine !== 'admin' && <Link to="/support" className="flex items-center gap-3 p-4 text-sm font-semibold text-accent-primary"><LifeBuoy size={18} /> Ask our support team</Link>}
    </div>
  );
}
