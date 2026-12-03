import { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { biometric, checkPin, hasPin, lockedForSeconds, removePin } from '../lib/pin';
import { supabase } from '../lib/supabase';
import { Banner, Button, Field, PasswordField, Screen, T } from './kit';

/** Locks on cold start and after 60s in background when a PIN is set. Wrong tries are rate-limited (see lib/pin). */
export default function AppLock({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState<boolean | null>(null);
  const [pin, setPin] = useState(''); const [err, setErr] = useState(''); const [wait, setWait] = useState(0);
  const [forgot, setForgot] = useState(false); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false);
  const bgAt = useRef(0);
  useEffect(() => { hasPin().then((h) => { setLocked(h); if (h) { lockedForSeconds().then(setWait); biometric().then((ok) => ok && setLocked(false)); } }); }, []);
  useEffect(() => {
    const s = AppState.addEventListener('change', async (st) => {
      if (st === 'background') bgAt.current = Date.now();
      else if (st === 'active' && bgAt.current && Date.now() - bgAt.current > 60000 && (await hasPin())) { setLocked(true); lockedForSeconds().then(setWait); }
    });
    return () => s.remove();
  }, []);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000); return () => clearTimeout(t); }, [wait]);
  if (locked === null) return null;
  if (!locked) return <>{children}</>;
  const go = async () => {
    const r = await checkPin(pin); setPin('');
    if (r.ok) { setLocked(false); setErr(''); setWait(0); return; }
    if (r.lockedFor) { setWait(r.lockedFor); setErr('Too many wrong attempts.'); } else setErr(`Wrong PIN. ${r.left} attempt${r.left === 1 ? '' : 's'} left before a short lock.`);
  };
  // Forgot PIN: allowed only after re-entering the account password (proves it is the owner, not someone who found the phone).
  const reset = async () => {
    setBusy(true); setErr('');
    const { data: u } = await supabase.auth.getUser();
    const { error } = u.user?.email ? await supabase.auth.signInWithPassword({ email: u.user.email, password: pw }) : { error: { message: 'Sign in again to reset your PIN.' } as any };
    setBusy(false);
    if (error) return setErr(error.message === 'Invalid login credentials' ? 'Wrong password.' : error.message);
    await removePin(); setPw(''); setForgot(false); setLocked(false);
  };
  return (
    <Screen style={{ justifyContent: 'center', gap: 12 }}>
      <T size="xl" bold>Mandi Khata</T>
      {forgot ? <>
        <T muted>Enter your account password to remove the PIN. You can set a new one in More → Security.</T>
        <PasswordField label="Account password" value={pw} onChangeText={setPw} />
        {!!err && <Banner tone="error" text={err} />}
        <Button label="Remove PIN and unlock" onPress={reset} loading={busy} disabled={!pw} />
        <View><Button kind="ghost" label="Back" onPress={() => { setForgot(false); setErr(''); }} /></View>
      </> : <>
        <T muted>Enter PIN to unlock</T>
        <Field label="PIN" secureTextEntry keyboardType="number-pad" maxLength={6} value={pin} onChangeText={setPin} editable={wait <= 0} onSubmitEditing={go} />
        {wait > 0 ? <Banner tone="error" text={`Locked. Try again in ${wait >= 60 ? `${Math.ceil(wait / 60)} min` : `${wait} s`}.`} /> : !!err && <Banner tone="error" text={err} />}
        <Button label="Unlock" onPress={go} disabled={wait > 0 || pin.length < 4} />
        <View><Button kind="ghost" label="Use fingerprint / face" onPress={async () => (await biometric()) && setLocked(false)} /></View>
        <View><Button kind="ghost" label="Forgot PIN?" onPress={() => { setForgot(true); setErr(''); }} /></View>
      </>}
    </Screen>
  );
}
