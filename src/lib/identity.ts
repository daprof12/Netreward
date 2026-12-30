import { create } from 'zustand';
import { askBiometrics } from '@/lib/biometrics';
import { useSecurityStore } from '@/stores/useSecurityStore';

interface IdentityStore { request: { title: string; answer: (ok: boolean) => void } | null }
export const useIdentityStore = create<IdentityStore>(() => ({ request: null }));

/** Asks for the fingerprint or PIN before money leaves the account. True at once when the person has set up neither. */
export async function confirmIdentity(title: string): Promise<boolean> {
  const { biometricsEnabled, hasPin } = useSecurityStore.getState();
  if (biometricsEnabled) {
    const ok = await askBiometrics(title); // null: this device has no fingerprint saved for NetReward
    if (ok) return true;
    if (ok === false && !hasPin) return false;
  }
  if (!hasPin) return true;
  useIdentityStore.getState().request?.answer(false);
  return new Promise((resolve) => useIdentityStore.setState({
    request: { title, answer: (ok) => { useIdentityStore.setState({ request: null }); resolve(ok); } },
  }));
}
