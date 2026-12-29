import { ModalFrame } from '@/components/ui/Modal';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft, Search, Filter, Plus, Upload, X, CheckCircle2,
  Clock, AlertCircle, Package, Code, Globe, Loader2,
  ShieldCheck, ShieldAlert, LayoutGrid, List, Coins,
  Download, ChevronDown
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import NrtAmount from '@/components/ui/NrtAmount';
import EmptyState from '@/components/ui/EmptyState';

type IntegrationStatus = 'pending' | 'integrated' | 'suspended';

interface StoreApp {
  id: string;
  store_id: string;
  service_id: string | null;
  app_name: string;
  app_category: string;
  app_logo_url: string | null;
  app_description: string | null;
  integration_status: IntegrationStatus;
  api_key_hint: string | null;
  unclaimed_nrt: number;
  claimed_nrt: number;
  source: 'manual' | 'csv_import' | 'auto_linked';
  created_at: string;
  // Joined from services
  sp_service_name: string | null;
  sp_logo_url: string | null;
  sp_verified: boolean | null;
  sp_status: string | null;
  web_url: string | null;
  android_url: string | null;
  ios_url: string | null;
  steam_url: string | null;
  playstation_url: string | null;
  xbox_url: string | null;
}

import { SERVICE_CATEGORIES } from '@/lib/platformConstants';
import { useLive } from '@/lib/liveSync';
const STATUS_FILTERS = ['All', 'integrated', 'pending', 'suspended'];

const statusConfig: Record<IntegrationStatus, { label: string; color: string; bg: string; icon: typeof CheckCircle2 }> = {
  integrated: { label: 'Integrated', color: 'text-green-500', bg: 'bg-green-500/10 border-green-500/20', icon: CheckCircle2 },
  pending: { label: 'Pending', color: 'text-amber-500', bg: 'bg-amber-500/10 border-amber-500/20', icon: Clock },
  suspended: { label: 'Suspended', color: 'text-red-500', bg: 'bg-red-500/10 border-red-500/20', icon: AlertCircle },
};

export default function StoreAppsPage() {
  usePageTitle('Store Apps');
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { showToast } = useToastStore();

  // Data state
  const [apps, setApps] = useState<StoreApp[]>([]);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Filter state
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');

  // Add App sheet
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [newApp, setNewApp] = useState({ name: '', category: 'Other', description: '' });
  const [isSaving, setIsSaving] = useState(false);

  // CSV import
  const csvRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);

  // ─── Fetch store id & apps ───────────────────────────────────
  useEffect(() => {
    if (!user?.id) return;
    fetchData();
  }, [user?.id]);
  useLive(['services', 'campaigns'], () => { if (user?.id) fetchData(true); });

  async function fetchData(quiet = false) {
    if (!quiet) setIsLoading(true);
    try {
      // Get store profile
      const { data: sp } = await supabase
        .from('store_profiles')
        .select('id')
        .eq('user_id', user!.id)
        .maybeSingle();

      if (!sp) { setIsLoading(false); return; }
      setStoreId(sp.id);

      // Fetch apps via view
      const { data, error } = await supabase
        .from('store_platform_apps_view')
        .select('*')
        .eq('store_id', sp.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setApps((data || []) as StoreApp[]);
    } catch (err: any) {
      showToast(err.message || 'Failed to load apps', 'danger');
    } finally {
      setIsLoading(false);
    }
  }

  // ─── Add app manually ────────────────────────────────────────
  const handleAddApp = async () => {
    if (!storeId || !newApp.name.trim()) return;
    setIsSaving(true);
    try {
      const { error } = await supabase.from('store_platform_apps').insert({
        store_id: storeId,
        app_name: newApp.name.trim(),
        app_category: newApp.category,
        app_description: newApp.description.trim() || null,
        source: 'manual',
        integration_status: 'pending',
      });
      if (error) throw error;
      showToast('App added! It will show as integrated once an SP links their API key.', 'success');
      setShowAddSheet(false);
      setNewApp({ name: '', category: 'Other', description: '' });
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Failed to add app', 'danger');
    } finally {
      setIsSaving(false);
    }
  };

  // ─── CSV Import ───────────────────────────────────────────────
  const handleCsvImport = async (file: File) => {
    if (!storeId) return;
    setIsImporting(true);
    try {
      const text = await file.text();
      const lines = text.split('\n').filter(l => l.trim());
      const header = lines[0].toLowerCase().split(',').map(h => h.trim());
      const nameIdx = header.indexOf('name');
      const categoryIdx = header.indexOf('category');
      const logoIdx = header.indexOf('logo_url');
      const descIdx = header.indexOf('description');

      if (nameIdx === -1) {
        showToast('CSV must have a "name" column', 'warning');
        return;
      }

      const rows = lines.slice(1).map(line => {
        const cols = line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
        return {
          store_id: storeId,
          app_name: cols[nameIdx] || '',
          app_category: categoryIdx >= 0 ? (cols[categoryIdx] || 'Other') : 'Other',
          app_logo_url: logoIdx >= 0 ? (cols[logoIdx] || null) : null,
          app_description: descIdx >= 0 ? (cols[descIdx] || null) : null,
          source: 'csv_import' as const,
          integration_status: 'pending' as const,
        };
      }).filter(r => r.app_name);

      if (rows.length === 0) { showToast('No valid rows found in CSV', 'warning'); return; }

      const { error } = await supabase.from('store_platform_apps').insert(rows);
      if (error) throw error;

      showToast(`${rows.length} app${rows.length > 1 ? 's' : ''} imported successfully!`, 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'CSV import failed', 'danger');
    } finally {
      setIsImporting(false);
      if (csvRef.current) csvRef.current.value = '';
    }
  };

  // ─── Filtered list ────────────────────────────────────────────
  const filtered = apps.filter(app => {
    const q = search.toLowerCase();
    const matchQ = !q || app.app_name.toLowerCase().includes(q) || (app.sp_service_name || '').toLowerCase().includes(q);
    const matchCat = categoryFilter === 'All' || app.app_category === categoryFilter;
    const matchStatus = statusFilter === 'All' || app.integration_status === statusFilter;
    return matchQ && matchCat && matchStatus;
  });

  const totalUnclaimed = apps.reduce((s, a) => s + (Number(a.unclaimed_nrt) || 0), 0);
  const totalClaimed = apps.reduce((s, a) => s + (Number(a.claimed_nrt) || 0), 0);
  const integratedCount = apps.filter(a => a.integration_status === 'integrated').length;

  // ─── Render ───────────────────────────────────────────────────
  return (
    <motion.div
      className="min-h-screen bg-bg-primary pb-24"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
    >
      {/* Header */}
      <div className="sticky top-0 z-50 bg-bg-primary/80 backdrop-blur-lg border-b border-glass-border px-4 py-4 flex items-center justify-between">
        <button aria-label="Back"
          onClick={() => navigate(-1)}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-bg-secondary text-text-primary hover:bg-glass-bg transition-colors"
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold">Store Apps</h1>
        <div className="flex items-center gap-2">
          <button aria-label={viewMode === 'list' ? 'Show as grid' : 'Show as list'}
            onClick={() => setViewMode(v => v === 'list' ? 'grid' : 'list')}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-bg-secondary text-text-secondary"
          >
            {viewMode === 'list' ? <LayoutGrid size={18} /> : <List size={18} />}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-5">

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Total Apps', value: apps.length.toString(), icon: Package, color: '#3B82F6' },
            { label: 'Integrated', value: integratedCount.toString(), icon: CheckCircle2, color: '#10B981' },
            { label: 'Unclaimed NRT', value: totalUnclaimed.toFixed(2), icon: Coins, color: '#F59E0B', isNrt: true },
          ].map(({ label, value, icon: Icon, color, isNrt }) => (
            <div key={label} className="glass rounded-2xl border border-glass-border p-3 flex flex-col gap-1">
              <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ backgroundColor: `${color}20` }}>
                <Icon size={14} style={{ color }} />
              </div>
              <p className="text-[10px] text-text-secondary font-bold uppercase tracking-wide leading-tight">{label}</p>
              <p className="font-black text-base text-text-primary leading-none">
                {isNrt ? <><span className="text-xs font-bold text-accent-primary">NRT </span>{value}</> : value}
              </p>
            </div>
          ))}
        </div>

        {/* Search & Actions */}
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search apps..."
              className="w-full bg-bg-secondary border border-glass-border rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:border-accent-primary"
            />
          </div>
          <button aria-label="Filter"
            onClick={() => setShowFilters(true)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border transition-colors text-sm font-semibold ${categoryFilter !== 'All' || statusFilter !== 'All'
              ? 'border-accent-primary text-accent-primary bg-accent-primary/10'
              : 'border-glass-border text-text-secondary bg-bg-secondary'
              }`}
          >
            <Filter size={15} />
          </button>
          <button
            onClick={() => csvRef.current?.click()}
            disabled={isImporting}
            className="flex items-center gap-1 px-3 py-2 rounded-xl border border-glass-border bg-bg-secondary text-text-secondary text-sm font-semibold disabled:opacity-50"
            title="Import CSV"
          >
            {isImporting ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
          </button>
          <button aria-label="Add"
            onClick={() => setShowAddSheet(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-accent-primary text-primary-foreground text-sm font-bold shadow-lg shadow-accent-primary/20"
          >
            <Plus size={15} />
          </button>
        </div>

        {/* CSV template hint */}
        <button
          onClick={() => {
            const csv = 'name,category,logo_url,description\nNetflix,Streaming,https://logo.url,Video streaming\nSpotify,Music,,Music streaming';
            const blob = new Blob([csv], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a'); a.href = url; a.download = 'store_apps_template.csv'; a.click();
          }}
          className="flex items-center gap-2 text-xs text-text-secondary hover:text-accent-primary transition-colors"
        >
          <Download size={12} /> Download CSV template
        </button>

        {/* App List */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-20 bg-bg-secondary rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Package size={32} />}
            title="No Apps Found"
            message={apps.length === 0
              ? "Add your first app manually or import a CSV. When SPs register services on your platform, they'll be auto-linked."
              : "No apps match your current filters."
            }
            action={apps.length === 0 ? { label: 'Add App', onClick: () => setShowAddSheet(true) } : undefined}
          />
        ) : (
          <div className={viewMode === 'grid' ? 'grid grid-cols-2 gap-3' : 'space-y-3'}>
            {filtered.map(app => {
              const status = statusConfig[app.integration_status];
              const StatusIcon = status.icon;
              const logo = app.sp_logo_url || app.app_logo_url;
              const displayName = app.sp_service_name || app.app_name;
              const totalNrt = (Number(app.unclaimed_nrt) || 0) + (Number(app.claimed_nrt) || 0);

              return (
                <motion.div
                  key={app.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`glass border border-glass-border rounded-xl overflow-hidden ${viewMode === 'grid' ? 'p-3 flex flex-col gap-2' : 'p-4 flex items-center gap-4'}`}
                >
                  {/* Logo */}
                  <div className={`rounded-xl bg-bg-secondary flex items-center justify-center shrink-0 overflow-hidden border border-glass-border ${viewMode === 'grid' ? 'w-10 h-10' : 'w-12 h-12'}`}>
                    {logo ? (
                      <img src={logo} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-lg font-black text-accent-primary uppercase">{displayName[0]}</span>
                    )}
                  </div>

                  <div className={`flex-1 min-w-0 ${viewMode === 'grid' ? '' : ''}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-sm text-text-primary truncate">{displayName}</p>
                      {app.sp_verified && (
                        <ShieldCheck size={12} className="text-green-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-[10px] text-text-secondary">{app.app_category}</p>

                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      {/* Status badge */}
                      <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase border ${status.bg} ${status.color}`}>
                        <StatusIcon size={9} />
                        {status.label}
                      </span>

                      {/* API Key hint */}
                      {app.api_key_hint && (
                        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-mono bg-bg-secondary border border-glass-border text-text-secondary">
                          <Code size={8} />
                          {app.api_key_hint}
                        </span>
                      )}

                      {/* Source badge */}
                      {app.source === 'auto_linked' && (
                        <span className="text-[9px] font-bold text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded-md border border-blue-500/20">AUTO</span>
                      )}
                      {app.source === 'csv_import' && (
                        <span className="text-[9px] font-bold text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded-md border border-purple-500/20">CSV</span>
                      )}
                    </div>

                    {/* NRT earnings */}
                    <div className="flex items-center gap-3 mt-2">
                      <div>
                        <p className="text-[9px] text-text-secondary uppercase font-bold">Unclaimed</p>
                        <p className="text-[11px] font-black text-amber-500">{Number(app.unclaimed_nrt).toFixed(4)} <span className="text-[8px]">NRT</span></p>
                      </div>
                      <div>
                        <p className="text-[9px] text-text-secondary uppercase font-bold">Claimed</p>
                        <p className="text-[11px] font-black text-green-500">{Number(app.claimed_nrt).toFixed(4)} <span className="text-[8px]">NRT</span></p>
                      </div>
                    </div>

                    {/* Platform URLs (compact) */}
                    {viewMode === 'list' && (app.web_url || app.android_url || app.ios_url || app.steam_url || app.playstation_url || app.xbox_url) && (
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        {[
                          { url: app.web_url, label: 'Web' },
                          { url: app.android_url, label: 'Android' },
                          { url: app.ios_url, label: 'iOS' },
                          { url: app.steam_url, label: 'Steam' },
                          { url: app.playstation_url, label: 'PS' },
                          { url: app.xbox_url, label: 'Xbox' },
                        ].filter(p => p.url).map(p => (
                          <a key={p.label} href={p.url!} target="_blank" rel="noreferrer"
                            className="flex items-center gap-0.5 text-[9px] font-bold text-accent-primary bg-accent-primary/10 px-1.5 py-0.5 rounded border border-accent-primary/20 hover:bg-accent-primary/20 transition-colors"
                          >
                            <Globe size={8} /> {p.label}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Hidden CSV input */}
      <input
        ref={csvRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) handleCsvImport(file);
        }}
      />

      {/* ── Filter Bottom Sheet ────────────────────────────── */}
      <AnimatePresence>
        {showFilters && (
          <ModalFrame onClose={() => setShowFilters(false)} position="bottom" className="w-full max-w-md glass rounded-t-[24px] border-t border-glass-border p-5 space-y-5 overflow-y-auto max-h-[92dvh]">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-lg">Filters</h3>
                <button aria-label="Close" onClick={() => setShowFilters(false)} className="p-1.5 bg-bg-secondary rounded-full"><X size={16} /></button>
              </div>

              <div>
                <p className="text-xs font-bold text-text-secondary uppercase mb-2">Category</p>
                <div className="flex flex-wrap gap-2">
                  {SERVICE_CATEGORIES.map(cat => (
                    <button key={cat} onClick={() => setCategoryFilter(cat)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${categoryFilter === cat ? 'bg-accent-primary/20 border-accent-primary text-accent-primary' : 'bg-bg-secondary border-glass-border text-text-secondary'
                        }`}>{cat}</button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-text-secondary uppercase mb-2">Integration Status</p>
                <div className="flex flex-wrap gap-2">
                  {STATUS_FILTERS.map(s => (
                    <button key={s} onClick={() => setStatusFilter(s)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border capitalize transition-colors ${statusFilter === s ? 'bg-accent-primary/20 border-accent-primary text-accent-primary' : 'bg-bg-secondary border-glass-border text-text-secondary'
                        }`}>{s}</button>
                  ))}
                </div>
              </div>

              <div className="flex gap-3">
                <button onClick={() => { setCategoryFilter('All'); setStatusFilter('All'); setShowFilters(false); }}
                  className="flex-1 py-3 rounded-xl bg-bg-secondary text-text-primary font-semibold border border-glass-border">Clear</button>
                <button onClick={() => setShowFilters(false)}
                  className="flex-1 py-3 rounded-xl bg-accent-primary text-primary-foreground font-semibold">Apply</button>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>

      {/* ── Add App Bottom Sheet ───────────────────────────── */}
      <AnimatePresence>
        {showAddSheet && (
          <ModalFrame onClose={() => setShowAddSheet(false)} position="bottom" className="w-full max-w-md glass rounded-t-[24px] border-t border-glass-border p-5 space-y-5 overflow-y-auto max-h-[92dvh]">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-lg">Add App Manually</h3>
                <button aria-label="Close" onClick={() => setShowAddSheet(false)} className="p-1.5 bg-bg-secondary rounded-full"><X size={16} /></button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-text-secondary uppercase mb-1 block">App / Service Name *</label>
                  <input aria-label="App / Service Name"
                    value={newApp.name}
                    onChange={e => setNewApp(p => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Netflix, Spotify, PlayStation Store"
                    className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-accent-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-text-secondary uppercase mb-1 block">Category</label>
                  <div className="relative">
                    <select aria-label="Category"
                      value={newApp.category}
                      onChange={e => setNewApp(p => ({ ...p, category: e.target.value }))}
                      className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-accent-primary appearance-none"
                    >
                      {SERVICE_CATEGORIES.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-text-secondary uppercase mb-1 block">Description (Optional)</label>
                  <textarea aria-label="Description (Optional)"
                    rows={2}
                    value={newApp.description}
                    onChange={e => setNewApp(p => ({ ...p, description: e.target.value }))}
                    placeholder="Brief description of this app/service..."
                    className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-accent-primary resize-none"
                  />
                </div>

                {/* Info banner */}
                <div className="flex items-start gap-2 bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-3">
                  <ShieldAlert size={15} className="text-blue-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-text-secondary leading-relaxed">
                    The API key will be <span className="font-semibold text-text-primary">automatically provided</span> when the SP registers this service and links it to your store. You will see a masked key hint — the full key is SP-owned and encrypted.
                  </p>
                </div>
              </div>

              <button
                onClick={handleAddApp}
                disabled={isSaving || !newApp.name.trim()}
                className="w-full py-3.5 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSaving ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
                Add App
              </button>
            </ModalFrame>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
