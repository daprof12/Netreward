import { ModalFrame } from '@/components/ui/Modal';
import { confirmAction } from '@/lib/confirm';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Link2, Loader2, X } from 'lucide-react';
import { createLinkCode, disconnectPartner, getLinkableCampaigns } from '@/lib/partnerReporting';
import { authenticateWith } from '@/lib/connectPartner';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { Button } from '@/components/ui/Button';

/** On a joined campaign: connects the user's account at the partner with one tap, or with a code where that isn't possible. */
export default function ConnectPartner({ campaignId }: { campaignId: string }) {
  const { user } = useAuthStore();
  const { showToast } = useToastStore();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['linkable_campaigns', user?.id], queryFn: getLinkableCampaigns, enabled: !!user, refetchOnWindowFocus: true });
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
  const name = partner.partner_name;

  const authenticate = async () => {
    setBusy(true);
    try {
      if (!(await authenticateWith(partner.partner_kind, partner.partner_id))) return; // leaving this page
      showToast('Finish connecting in your browser.', 'success');
    } catch (e: any) {
      showToast(e.message || 'Could not connect', 'danger');
    }
    setBusy(false);
  };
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
    if (!(await confirmAction({ title: `Disconnect ${name}?`, message: 'Usage there will stop earning NRT.', confirmLabel: 'Disconnect', danger: true }))) return;
    setBusy(true);
    try {
      await disconnectPartner(partner.link_id!);
      showToast(`${name} disconnected`, 'success');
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
      <div className="text-xs" onClick={e => e.stopPropagation()}>
        {partner.link_id ? (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-text-secondary min-w-0">
              <BadgeCheck size={14} className="shrink-0 text-accent-primary" />
              <span className="truncate">Connected to {name}{partner.account_name ? ` as ${partner.account_name}` : ''}</span>
            </span>
            <button type="button" onClick={disconnect} disabled={busy} className="shrink-0 font-bold text-text-secondary disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" /> : 'Disconnect'}
            </button>
          </div>
        ) : partner.one_tap ? (
          <div className="space-y-1.5">
            <Button type="button" onClick={authenticate} disabled={busy} className="w-full">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />} Authenticate with {name}
            </Button>
            <p className="text-center text-text-secondary">
              Needed once to earn. <button type="button" onClick={getCode} disabled={busy} className="font-bold underline underline-offset-2 disabled:opacity-50">Use a code on a TV or console</button>
            </p>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-text-secondary min-w-0"><Link2 size={14} className="shrink-0" /><span className="truncate">Connect {name} to earn</span></span>
            <button type="button" onClick={getCode} disabled={busy} className="shrink-0 font-bold text-accent-primary disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" /> : 'Get code'}
            </button>
          </div>
        )}
      </div>
      {code && (
        <ModalFrame onClose={close} position="center" className="w-full max-w-sm bg-bg-card border border-glass-border rounded-3xl p-6 text-center max-h-[92dvh] overflow-y-auto">
            <div className="flex justify-end"><button type="button" onClick={close} title="Close" className="p-1.5 bg-bg-secondary rounded-full"><X size={16} /></button></div>
            <h3 className="text-lg font-bold text-text-primary">Connect {name}</h3>
            <p className="text-xs text-text-secondary mt-2">Sign in at {name} and enter this code there. Don't give it to anyone else.</p>
            <p className={`text-3xl font-mono font-black my-6 select-all ${left ? 'text-accent-primary' : 'text-text-secondary line-through'}`}>{code.code}</p>
            <p className="text-xs text-text-secondary">{left ? `Works once. Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'This code has expired.'}</p>
            <Button type="button" onClick={left ? close : getCode} disabled={busy} className="mt-5 w-full">{left ? 'Done' : 'Get a new code'}</Button>
        </ModalFrame>
      )}
    </>
  );
}
