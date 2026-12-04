import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { passwordSchema } from '@mandimart/shared';
import { supabase } from '../src/lib/supabase';
import { parseRecoveryUrl } from '../src/lib/recoveryUrl';
import { Banner, Button, KScroll as ScrollView, PasswordField, Screen, T } from '../src/ui/kit';

/** Opened by the link in the "reset password" email (mandimart://reset#access_token=…): signs the user in with that one-time link and asks for a new password. */
export default function Reset() {
  const router = useRouter(); const url = Linking.useURL();
  const [state, setState] = useState<'checking' | 'ready' | 'bad' | 'done'>('checking');
  const [why, setWhy] = useState<'expired' | 'invalid'>('invalid');
  const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const used = useRef<string | null>(null);

  useEffect(() => {
    if (!url || used.current === url) return;   // the link is read once; re-renders must not replay it
    used.current = url;
    const r = parseRecoveryUrl(url);
    if (!r.ok) { setWhy(r.reason); setState('bad'); return; }
    supabase.auth.setSession({ access_token: r.accessToken, refresh_token: r.refreshToken }).then(({ error }) => {
      if (error) { setWhy('expired'); setState('bad'); } else setState('ready');
    });
  }, [url]);

  const save = async () => {
    setErr('');
    const v = passwordSchema.safeParse(pw);
    if (!v.success) return setErr(v.error.issues[0]!.message);
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: v.data });
    setBusy(false);
    if (error) return setErr(/different from the old|same password/i.test(error.message) ? 'Choose a password you have not used before.' : error.message);
    setState('done');
  };
  const leave = () => router.replace('/auth');   // the router then sends a signed-in user to the app / payment screen

  return (
    <Screen top>
      <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 48, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <T size="xxl" bold>Mandi Khata</T>
        {state === 'checking' && <T muted>Checking your reset link…</T>}
        {state === 'bad' && <>
          <Banner tone="error" text={why === 'expired' ? 'This reset link has expired or was already used. Request a new one.' : 'This does not look like a valid reset link. Open the link from the latest reset email on this phone.'} />
          <Button label="Back to login" onPress={leave} />
        </>}
        {state === 'ready' && <>
          <T muted>Set a new password</T>
          <PasswordField label="New password" value={pw} onChangeText={setPw} onSubmitEditing={save} />
          <T size="xs" muted>At least 8 characters, with a letter and a number.</T>
          {!!err && <Banner tone="error" text={err} />}
          <Button label="Save new password" onPress={save} loading={busy} />
        </>}
        {state === 'done' && <>
          <Banner tone="warn" text="Your password has been changed. You are signed in." />
          <View><Button label="Continue" onPress={leave} /></View>
        </>}
      </ScrollView>
    </Screen>
  );
}
