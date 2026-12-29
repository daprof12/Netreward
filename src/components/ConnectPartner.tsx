import { ModalFrame } from '@/components/ui/Modal';
import { confirmAction } from '@/lib/confirm';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Loader2, X } from 'lucide-react';
import { createLinkCode, disconnectPartner, getLinkableCampaigns } from '@/lib/partnerReporting';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';

/** On a joined campaign: gives the one-time code that connects the user's account at the partner. */
export default function ConnectPartner({ campaignId }: { campaignId: string }) {
  const { user } = useAuthStore();
  const { showToast } = useToastStore();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['linkable_campaigns', user?.id], queryFn: getLinkableCampaigns, enabled: !!user });
  const partner = data?.find(c => c.campaign_id === campaignId);
  const [code, setCode] = useState<{ code: string; expires_at: string } | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['linkable_campaigns', user?.id] });

  useEffect(() => {
    if (!code) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((Date.parse(code.expires_at) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [code]);

  if (!partner) return null;

  const getCode = async () => {
    setBusy(true);
    try {
      setCode(await createLinkCode(campaignId));
    } catch (e: any) {
      showToast(e.message || 'Could not create a code', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!(await confirmAction({ title: `Disconnect ${partner.partner_name}?`, message: 'Usage there will stop earning NRT.', confirmLabel: 'Disconnect', danger: true }))) return;
    setBusy(true);
    try {
      await disconnectPartner(partner.link_id!);
      showToast(`${partner.partner_name} disconnected`, 'success');
      await refresh();
    } catch (e: any) {
      showToast(e.message || 'Could not disconnect', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const close = () => { setCode(null); refresh(); };

  return (
    <>
      <div className="flex items-center justify-between gap-2 text-xs" onClick={e => e.stopPropagation()}>
        <span className="flex items-center gap-1.5 text-text-secondary min-w-0">
          <Link2 size={14} className="shrink-0" />
          <span className="truncate">{partner.link_id ? `Connected to ${partner.partner_name}` : `Connect ${partner.partner_name} to earn`}</span>
        </span>
        <button type="button" onClick={partner.link_id ? disconnect : getCode} disabled={busy}
          className={`shrink-0 font-bold disabled:opacity-50 ${partner.link_id ? 'text-text-secondary' : 'text-accent-primary'}`}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : partner.link_id ? 'Disconnect' : 'Get code'}
        </button>
      </div>
      {code && (
        <ModalFrame onClose={close} position="center" className="w-full max-w-sm bg-bg-card border border-glass-border rounded-3xl p-6 text-center max-h-[92dvh] overflow-y-auto">
            <div className="flex justify-end"><button type="button" onClick={close} title="Close" className="p-1.5 bg-bg-secondary rounded-full"><X size={16} /></button></div>
            <h3 className="text-lg font-bold text-text-primary">Connect {partner.partner_name}</h3>
            <p className="text-xs text-text-secondary mt-2">Sign in at {partner.partner_name} and enter this code there. Don't give it to anyone else.</p>
            <p className={`text-3xl font-mono font-black my-6 select-all ${left ? 'text-accent-primary' : 'text-text-secondary line-through'}`}>{code.code}</p>
            <p className="text-xs text-text-secondary">{left ? `Works once. Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'This code has expired.'}</p>
            <button type="button" onClick={left ? close : getCode} disabled={busy} className="mt-5 w-full py-3 rounded-xl bg-accent-primary text-primary-foreground text-sm font-bold disabled:opacity-50">{left ? 'Done' : 'Get a new code'}</button>
        </ModalFrame>
      )}
    </>
  );
}
