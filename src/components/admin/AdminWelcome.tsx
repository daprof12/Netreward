import { Link } from 'react-router-dom';
import { ArrowRight, Lock } from 'lucide-react';
import { useAdminTodo } from '@/hooks/useAdminTodo';
import { useAdminAccess } from '@/stores/useAdminAccess';
import type { LucideIcon } from 'lucide-react';

export interface AdminLink { label: string; to: string; icon: LucideIcon }

/** The first page for admins whose role does not include the platform totals. */
export function AdminWelcome({ links }: { links: AdminLink[] }) {
  const { items } = useAdminTodo();
  const names = useAdminAccess(s => s.names);
  const waiting = (to: string) => items.find(i => i.to === to);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-text-primary">Your work</h1>
        <p className="text-sm text-text-secondary">Role: {names.join(', ')}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {links.map(({ label, to, icon: Icon }) => {
          const todo = waiting(to);
          return (
            <li key={to}>
              <Link to={to} className="flex min-h-20 items-center gap-4 rounded-2xl border border-glass-border bg-bg-card p-4 transition-colors hover:border-accent-primary">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-primary text-white"><Icon size={20} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-text-primary">{label}</span>
                  {todo && <span className={`block text-sm ${todo.count ? 'font-bold text-accent-primary' : 'text-text-secondary'}`}>{todo.count ? `${todo.count} waiting` : 'Nothing waiting'}</span>}
                </span>
                <ArrowRight size={18} className="shrink-0 text-text-secondary" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function NoAccess({ title, message, action }: { title: string; message: string; action?: React.ReactNode }) {
  return (
    <div role="status" className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <span className="mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-bg-secondary text-text-secondary"><Lock size={28} /></span>
      <h1 className="text-xl font-black text-text-primary">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-text-secondary">{message}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
