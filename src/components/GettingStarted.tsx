import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, X } from 'lucide-react';
import { endStart, startIsOver, useGettingStarted } from '@/hooks/useGettingStarted';
import { useAuthStore } from '@/stores/useAuthStore';

/** Shows new people what to do next. Goes away when everything is done, or when they close it. */
export default function GettingStarted({ seller }: { seller?: Parameters<typeof useGettingStarted>[0] }) {
  const user = useAuthStore((s) => s.user), role = seller?.role ?? 'user';
  const key = `nrt_start_closed_${user?.id}_${role}`;
  const [closed, setClosed] = useState(() => localStorage.getItem(key) === '1');
  const steps = useGettingStarted(seller);
  const over = startIsOver(user, role), finished = !!steps?.length && steps.every((s) => s.done);
  useEffect(() => { if ((finished || closed) && !over) void endStart(role).catch(() => {}); }, [finished, closed, over, role]);
  if (over || closed || !steps) return null;
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);

  return (
    <section aria-labelledby="start-title" className="glass rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="start-title" className="font-bold">Get started</h2>
          <p className="text-xs text-text-secondary mt-0.5">{done} of {steps.length} done</p>
        </div>
        <button type="button" aria-label="Hide this list" onClick={() => { localStorage.setItem(key, '1'); setClosed(true); }} className="-m-2 p-3 text-text-secondary rounded-full"><X size={18} /></button>
      </div>
      <div className="h-1.5 bg-bg-secondary rounded-full overflow-hidden my-4" aria-hidden>
        <div className="h-full bg-accent-primary rounded-full transition-[width] duration-500" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol className="space-y-1">
        {steps.map((step, i) => {
          const mark = (
            <span aria-hidden className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${step.done ? 'bg-accent-primary text-white' : i === next ? 'border-2 border-accent-primary text-accent-primary' : 'border-2 border-text-secondary/30 text-text-secondary'}`}>
              {step.done ? <Check size={15} /> : i + 1}
            </span>
          );
          return (
            <li key={step.title}>
              {step.done
                ? <div className="flex items-center gap-3 py-2 text-sm text-text-secondary">{mark}<span className="line-through">{step.title}</span><span className="sr-only">done</span></div>
                : <Link to={step.to} className="flex items-center gap-3 py-2 min-h-11 rounded-xl group">
                    {mark}
                    <span className="flex-1 min-w-0"><span className="block text-sm font-semibold">{step.title}</span>{i === next && <span className="block text-xs text-text-secondary mt-0.5">{step.text}</span>}</span>
                    <ChevronRight size={18} className="text-text-secondary group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition-transform" />
                  </Link>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
