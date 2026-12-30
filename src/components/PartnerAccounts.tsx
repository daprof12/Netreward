import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Link2, Loader2 } from 'lucide-react';
import { authenticateWith } from '@/lib/connectPartner';
import { confirmAction } from '@/lib/confirm';
import { webLink } from '@/lib/links';
import { disconnectPartner, getPartnerAccounts, type PartnerAccount } from '@/lib/partnerReporting';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { Button } from '@/components/ui/Button';

/** Accounts at NetReward's partners: connected by signing in there, never by typing a name. */
export default function PartnerAccounts({ search = '' }: { search?: string }) {
  const { user } = useAuthStore(), { showToast } = useToastStore(), queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['linkable_campaigns', 'accounts', user?.id], queryFn: getPartnerAccounts, enabled: !!user, refetchOnWindowFocus: true, retry: false });
  const [busy, setBusy] = useState<string | null>(null);
  const shown = (data ?? []).filter(p => p.connects.join(' ').toLowerCase().includes(search.trim().toLowerCase()));

  const connect = async (p: PartnerAccount) => {
    setBusy(p.partner_id);
    try {
      if (await authenticateWith(p.partner_kind, p.partner_id)) { showToast('Finish connecting in your browser.', 'success'); setBusy(null); }
    } catch (e: any) { showToast(e.message || 'Could not connect', 'danger'); setBusy(null); }
  };
  const disconnect = async (p: PartnerAccount) => {
    if (!(await confirmAction({ title: `Disconnect ${p.name}?`, message: 'Usage there will stop earning NRT.', confirmLabel: 'Disconnect', danger: true }))) return;
    setBusy(p.partner_id);
    try {
      for (const id of p.link_ids) await disconnectPartner(id);
      showToast(`${p.name} disconnected`, 'success');
    } catch (e: any) { showToast(e.message || 'Could not disconnect', 'danger'); }
    finally { setBusy(null); void queryClient.invalidateQueries({ queryKey: ['linkable_campaigns'] }); }
  };

  if (error) return <p role="alert" className="text-sm text-text-secondary">Your partner accounts could not be loaded. Please try again later.</p>;
  if (!data) return <Loader2 size={20} className="mx-auto animate-spin text-text-secondary" />;
  if (!shown.length) return <p className="text-sm text-text-secondary">{search ? 'No partner with this name.' : 'No partner offers sign-in yet.'}</p>;
  return (
    <ul className="space-y-3">
      {shown.map(p => {
        const logo = webLink(p.logo_url), on = p.link_ids.length > 0;
        return (
          <li key={p.partner_id} className="glass border border-glass-border rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              {logo ? <img src={logo} alt="" className="w-10 h-10 rounded-full object-cover bg-bg-secondary shrink-0" /> : <span className="w-10 h-10 rounded-full bg-bg-secondary grid place-items-center font-black shrink-0">{p.name.charAt(0)}</span>}
              <div className="min-w-0 flex-1">
                <p className="font-bold text-text-primary truncate">{p.connects.join(' and ')}</p>
                <p className="text-xs text-text-secondary break-words">{on ? `Connected${p.account_name ? ` as ${p.account_name}` : ''}${p.player_id ? `, player ID ${p.player_id}` : ''}` : 'Sign in there once. It works on all your devices.'}</p>
              </div>
              {on && <button type="button" onClick={() => disconnect(p)} disabled={!!busy} className="shrink-0 min-h-11 px-2 text-xs font-bold text-text-secondary disabled:opacity-50">{busy === p.partner_id ? <Loader2 size={14} className="animate-spin" /> : 'Disconnect'}</button>}
            </div>
            {on && p.connected ? <p className="flex items-center gap-1.5 text-xs font-bold text-accent-primary"><BadgeCheck size={14} /> Confirmed by {p.name}</p>
              : p.one_tap && <Button type="button" onClick={() => connect(p)} disabled={!!busy} className="w-full">
                {busy === p.partner_id ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />} Authenticate with {p.name}
              </Button>}
          </li>
        );
      })}
    </ul>
  );
}
