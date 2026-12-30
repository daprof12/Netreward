import { useSecurityStore } from '@/stores/useSecurityStore';
// Fingerprint / face check with the device's own sensor (WebAuthn). The browser asks the person; we only learn yes or no.
const random = () => crypto.getRandomValues(new Uint8Array(32));
const toText = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const toBytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const biometricsAvailable = async () =>
  !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false));

/** Registers this device and returns the key id to remember. Throws when the person cancels. */
export async function registerBiometrics(userName: string): Promise<string> {
  const key = await navigator.credentials.create({
    publicKey: {
      challenge: random(), rp: { name: 'NetReward' }, user: { id: random(), name: userName, displayName: userName },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000,
    },
  }) as PublicKeyCredential | null;
  if (!key) throw new Error('No key was created');
  return toText(key.rawId);
}

/** True only when the device itself confirmed the person. */
export async function checkBiometrics(keyId: string | null): Promise<boolean> {
  if (!keyId) return false;
  try {
    const a = await navigator.credentials.get({
      publicKey: { challenge: random(), allowCredentials: [{ type: 'public-key', id: toBytes(keyId) }], userVerification: 'required', timeout: 60000 },
    }) as PublicKeyCredential | null;
    if (!a) return false;
    // Bit 3 of the flags byte says that the person was verified, not only present.
    return (new Uint8Array((a.response as AuthenticatorAssertionResponse).authenticatorData)[32] & 4) !== 0;
  } catch { return false; }
}

/** Asks for the fingerprint of this device. The phone app shows the title, a browser has its own words. */
export async function askBiometrics(_title: string): Promise<boolean | null> {
  const { biometricKeyId } = useSecurityStore.getState();
  return biometricKeyId ? checkBiometrics(biometricKeyId) : null;
}
