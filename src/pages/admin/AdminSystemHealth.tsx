import { useCallback, useEffect, useState } from 'react';
import { Activity, Database, Server, HardDrive, RefreshCw } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { supabase } from '@/lib/supabase';
import { useToastStore } from '@/stores/useToastStore';

interface Health {
  connections: number; maxConnections: number; databaseBytes: number; cacheHit: number | null; startedAt: string;
  reports: { at: string; paid: number; refused: number }[];
}
const axis = { axisLine: false, tickLine: false, tick: { fontSize: 11, fill: 'var(--text-secondary)' } } as const;
const tip = { contentStyle: { borderRadius: 12, border: '1px solid var(--glass-border)', background: 'var(--bg-card)' } };

// Measured now: response time from this browser, and the database's own figures.
export default function AdminSystemHealth() {
  const { showToast } = useToastStore();
  const [health, setHealth] = useState<Health | null>(null);
  const [pings, setPings] = useState<{ time: string; ms: number }[]>([]);
  const [down, setDown] = useState(false);

  const check = useCallback(async (tell = false) => {
    const t = performance.now();
    const { data, error } = await supabase.rpc('admin_health');
    const ms = Math.round(performance.now() - t);
    setDown(!!error);
    if (error) { if (tell) showToast(error.message || 'The database did not answer', 'danger'); return; }
    setHealth(data as Health);
    setPings(p => [...p.slice(-29), { time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), ms }]);
  }, [showToast]);

  useEffect(() => {
    void check(true);
    const id = setInterval(() => { if (!document.hidden) void check(); }, 15000);
    return () => clearInterval(id);
  }, [check]);

  const cards = [
    { label: 'Database', value: down ? 'Not answering' : health ? 'Online' : '…', sub: health ? `running since ${new Date(health.startedAt).toLocaleDateString()}` : '', icon: Activity, color: down ? '#EF4444' : '#10B981' },
    { label: 'Response time', value: pings.length ? `${pings[pings.length - 1].ms} ms` : '…', sub: 'from this browser', icon: Server, color: '#3B82F6' },
    { label: 'Connections', value: health ? `${health.connections} of ${health.maxConnections}` : '…', sub: 'in use', icon: Database, color: '#6366f1' },
    { label: 'Database size', value: health ? `${(health.databaseBytes / 1e6).toFixed(0)} MB` : '…', sub: health?.cacheHit != null ? `${health.cacheHit}% read from memory` : '', icon: HardDrive, color: '#F59E0B' },
  ];
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">System Health</h2>
          <p className="text-sm text-text-secondary">Measured now, again every 15 seconds. Uptime and server load are in the Supabase dashboard.</p>
        </div>
        <button onClick={() => check(true)} title="Check now" className="p-2 bg-bg-secondary border border-glass-border rounded-xl"><RefreshCw size={16} /></button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map(({ label, value, sub, icon: Icon, color }) => (
          <div key={label} className="bg-bg-card border border-glass-border rounded-xl p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${color}20`, color }}><Icon size={20} /></div>
            <div>
              <p className="text-xs text-text-secondary">{label}</p>
              <h3 className="text-lg font-black text-text-primary">{value}</h3>
              <p className="text-[10px] text-text-secondary">{sub}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-bg-card border border-glass-border rounded-xl p-5">
          <h3 className="font-bold mb-4">Response time since you opened this page (ms)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={pings}><XAxis dataKey="time" {...axis} /><YAxis {...axis} /><Tooltip {...tip} /><Line dataKey="ms" stroke="#3B82F6" strokeWidth={2} isAnimationActive={false} /></LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-bg-card border border-glass-border rounded-xl p-5">
          <h3 className="font-bold mb-4">Usage reports per hour, last 24 hours</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(health?.reports ?? []).map(r => ({ ...r, time: new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }))}>
                <XAxis dataKey="time" {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} />
                <Bar dataKey="paid" name="Paid" stackId="a" fill="#10B981" /><Bar dataKey="refused" name="Not paid" stackId="a" fill="#F59E0B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
