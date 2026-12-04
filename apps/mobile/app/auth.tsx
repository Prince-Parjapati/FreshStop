import { useState } from 'react';
import { KScroll as ScrollView } from '../src/ui/kit';
import { View } from 'react-native';
import { registerSchema } from '@mandimart/shared';
import { supabase } from '../src/lib/supabase';
import { Banner, Button, Field, PasswordField, Screen, T } from '../src/ui/kit';

/** Turn a server/network error into something a shopkeeper can act on. Order matters: most specific first. */
const friendly = (m: string) => {
  const s = m.toLowerCase();
  if (s.includes('invalid login')) return 'Wrong email or password.';
  if (s.includes('email not confirmed')) return 'Please confirm your email first — open the link we sent you, then log in.';
  if (s.includes('already registered') || s.includes('already been registered')) return 'This email is already registered. Please log in, or tap “Forgot password?”.';
  if (s.includes('rate limit') || s.includes('too many') || s.includes('security purposes')) return 'Too many attempts. Please wait a few minutes and try again.';
  if (s.includes('network') || s.includes('fetch')) return 'No internet connection. Connect and try again.';
  if (s.includes('database error')) return 'We could not create your account right now. Please try again in a minute or contact support.';
  return m;
};

// Where the reset email's link sends the user (registered as a scheme in app.json; must be in Supabase → Auth → Redirect URLs).
const RESET_REDIRECT = 'mandimart://reset';
type Mode = 'login' | 'register' | 'reset';
export default function Auth() {
  const [mode, setMode] = useState<Mode>('login');
  const [f, setF] = useState({ fullName: '', shopName: '', phone: '', email: '', password: '', city: '', language: 'hi' as 'hi' | 'en' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const switchTo = (m: Mode) => { setMode(m); setMsg(null); setErrs({}); };

  const sendLink = async (email: string) => {
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErrs({ email: 'Enter your registered email' });
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: RESET_REDIRECT });
    // Supabase answers the same whether or not the email exists, so showing real errors (rate limit, mail server down) leaks nothing.
    if (error) return setMsg({ t: friendly(error.message) });
    setMsg({ t: 'If this email is registered, a password-reset link is on its way. Open it on this phone (check spam too) and you can set a new password.', ok: true });
  };

  const submit = async () => {
    setMsg(null); setErrs({});
    setBusy(true);
    try {
      const email = f.email.trim().toLowerCase();
      if (mode === 'reset') return await sendLink(email);

      if (mode === 'login') {
        if (!email || !f.password) return setMsg({ t: 'Enter your email and password.' });
        const { error } = await supabase.auth.signInWithPassword({ email, password: f.password });
        if (error) setMsg({ t: friendly(error.message) });
        return;
      }

      const r = registerSchema.safeParse({ ...f, email });
      if (!r.success) { setErrs(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]))); return; }
      // Say "number already used" before creating anything (the database rejects duplicate numbers; signUp can only report a generic error).
      const taken = await supabase.rpc('phone_in_use', { p_phone: r.data.phone });
      if (!taken.error && taken.data === true) return setErrs({ phone: 'This mobile number is already registered. Please log in, or use a different number.' });
      const { data, error } = await supabase.auth.signUp({ email: r.data.email, password: r.data.password, options: { data: { full_name: r.data.fullName, shop_name: r.data.shopName, phone: r.data.phone, city: r.data.city, language: r.data.language } } });
      if (error) return setMsg({ t: friendly(error.message) });
      // With "confirm email" on, an email that already has an account comes back as a user with no identities (and no error).
      if (data.user && (data.user.identities?.length ?? 1) === 0) return setMsg({ t: friendly('User already registered') });
      // With "confirm email" on, signUp returns no session: tell the user instead of leaving them on a dead screen.
      if (!data.session) { setMsg({ t: 'Account created. We sent a confirmation link to your email — open it, then come back and log in.', ok: true }); setMode('login'); setF((p) => ({ ...p, password: '' })); }
    } catch (e: any) {
      setMsg({ t: friendly(String(e?.message ?? e)) });
    } finally { setBusy(false); }
  };

  const title = mode === 'login' ? 'Login to continue' : mode === 'register' ? 'Create your shop account' : 'Reset your password';
  const action = mode === 'login' ? 'Login' : mode === 'register' ? 'Register' : 'Send reset link';
  return (
    <Screen top>
      <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 48, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <T size="xxl" bold>Mandi Khata</T>
        <T muted>{title}</T>
        {mode === 'register' && <>
          <Field label="Your name" value={f.fullName} onChangeText={set('fullName')} error={errs.fullName} autoCapitalize="words" />
          <Field label="Shop name" value={f.shopName} onChangeText={set('shopName')} error={errs.shopName} autoCapitalize="words" />
          <Field label="Mobile" keyboardType="number-pad" maxLength={10} value={f.phone} onChangeText={(v) => set('phone')(v.replace(/\D/g, ''))} error={errs.phone} />
          <Field label="City" value={f.city} onChangeText={set('city')} error={errs.city} autoCapitalize="words" />
        </>}
        <Field label="Email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" value={f.email} onChangeText={set('email')} error={errs.email} />
        {mode !== 'reset' && <PasswordField label="Password" value={f.password} onChangeText={set('password')} error={errs.password} onSubmitEditing={submit} />}
        {mode === 'register' && <T size="xs" muted>At least 8 characters, with a letter and a number.</T>}
        {!!msg && <Banner tone={msg.ok ? 'warn' : 'error'} text={msg.t} />}
        <Button label={action} onPress={submit} loading={busy} />
        {mode === 'login' && <View><Button kind="ghost" label="Forgot password?" onPress={() => switchTo('reset')} /></View>}
        <View><Button kind="ghost" label={mode === 'login' ? 'New here? Register' : mode === 'register' ? 'Have an account? Login' : 'Back to login'} onPress={() => switchTo(mode === 'login' ? 'register' : 'login')} /></View>
      </ScrollView>
    </Screen>
  );
}
