import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAdminTodo } from '@/hooks/useAdminTodo';

/** Work that waits for an admin, counted live. */
export default function AdminTodoBell() {
  const [open, setOpen] = useState(false);
  const { items, reload } = useAdminTodo();
  const waiting = items.some(i => i.count);
  if (!items.length) return null;
  return (
    <div className="relative">
      <button onClick={() => { setOpen(!open); void reload(); }} title="Waiting for you" className="p-1.5 rounded-lg hover:bg-bg-secondary text-text-secondary transition-colors relative">
        <Bell size={18} />
        {waiting && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-accent-primary" />}
      </button>
      {open && <>
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
        <div className="absolute right-0 top-full mt-2 w-72 bg-bg-card border border-glass-border rounded-2xl shadow-2xl z-50 p-2">
          {items.map(t => (
            <Link key={t.to} to={t.to} onClick={() => setOpen(false)} className="flex justify-between px-3 py-2 rounded-lg text-sm hover:bg-bg-secondary">
              <span>{t.label}</span><b className={t.count ? 'text-accent-primary' : 'text-text-secondary'}>{t.count ?? '?'}</b>
            </Link>
          ))}
        </div>
      </>}
    </div>
  );
}
