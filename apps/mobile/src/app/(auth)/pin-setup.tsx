import { Redirect } from 'expo-router';

// The PIN is set in one place only, which asks for the current PIN first.
export default function PinSetupScreen() {
  return <Redirect href="/settings/pin" />;
}
