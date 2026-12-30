import * as LocalAuthentication from 'expo-local-authentication';

/** True when this phone has a fingerprint or face set up that is strong enough to protect an account. */
export const biometricsAvailable = async () =>
  (await LocalAuthentication.getEnrolledLevelAsync().catch(() => LocalAuthentication.SecurityLevel.NONE)) ===
  LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG;

/** True only when the phone itself confirmed the person. The phone's own passcode does not count. */
export async function checkBiometrics(promptMessage: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Use PIN',
      fallbackLabel: '',
      disableDeviceFallback: true,
      biometricsSecurityLevel: 'strong',
    });
    return result.success;
  } catch {
    return false;
  }
}

/** The same question under the name that the shared code uses. */
export const askBiometrics = (title: string): Promise<boolean | null> => checkBiometrics(title);
