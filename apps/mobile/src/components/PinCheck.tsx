import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import PinPad from '@/components/PinPad';
import { MAX_TRIES, useSecurityStore } from '@/stores/useSecurityStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeColors } from '@/theme';

/** Asks for the current PIN. Too many wrong tries sign the person out, wherever the PIN was asked. */
export default function PinCheck({ check, onSuccess }: { check: (pin: string) => Promise<boolean>; onSuccess?: () => void }) {
  const colors = useThemeColors();
  const { fails, waitUntil } = useSecurityStore();
  const signOut = useAuthStore((s) => s.signOut);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const wait = Math.max(0, Math.ceil((waitUntil - now) / 1000));
  const signingOut = fails >= MAX_TRIES;

  useEffect(() => {
    if (!waitUntil) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waitUntil]);

  useEffect(() => {
    if (signingOut) signOut().catch(() => setProblem('Could not sign out. Close the app and open it again.'));
  }, [signingOut, signOut]);

  const handleChange = async (next: string) => {
    setPin(next);
    setProblem('');
    if (next.length < 4) return;
    setBusy(true);
    try {
      if (await check(next)) onSuccess?.();
      else setProblem('Wrong PIN.');
    } catch {
      setProblem('Could not check the PIN. Try again.');
    }
    setPin('');
    setBusy(false);
  };

  const left = MAX_TRIES - fails;
  const message = problem.startsWith('Could not') ? problem
    : signingOut ? 'Too many wrong tries. Signing you out…'
    : wait > 0 ? `Wrong PIN. Try again in ${wait}s. ${left} ${left === 1 ? 'try' : 'tries'} left before you are signed out.`
    : problem;

  return (
    <>
      <PinPad value={pin} onChange={handleChange} disabled={busy || signingOut || wait > 0} />
      <Text accessibilityLiveRegion="polite" style={{ color: colors.error, fontSize: 14, textAlign: 'center', minHeight: 40 }}>
        {message}
      </Text>
    </>
  );
}
