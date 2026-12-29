import { create } from 'zustand';
import { checkBiometrics } from '@/lib/biometrics';
import { useSecurityStore } from '@/stores/useSecurityStore';

interface IdentityStore { request: { title: string; answer: (ok: boolean) => void } | null }
export const useIdentityStore = create<IdentityStore>(() => ({ request: null }));

/** Asks for the fingerprint or PIN before money leaves the account. True at once when the person has set up neither. */
export async function confirmIdentity(title: string): Promise<boolean> {
  const { biometricsEnabled, biometricKeyId, hasPin } = useSecurityStore.getState();
  if (biometricsEnabled && biometricKeyId) {
    if (await checkBiometrics(biometricKeyId)) return true;
    if (!hasPin) return false;
  }
  if (!hasPin) return true;
  useIdentityStore.getState().request?.answer(false);
  return new Promise((resolve) => useIdentityStore.setState({
    request: { title, answer: (ok) => { useIdentityStore.setState({ request: null }); resolve(ok); } },
  }));
}
