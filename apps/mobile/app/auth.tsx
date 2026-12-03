import { useState } from 'react';
import { KScroll as ScrollView } from '../src/ui/kit';
import { View } from 'react-native';
import { registerSchema } from '@mandimart/shared';
import { supabase } from '../src/lib/supabase';
import { Banner, Button, Field, PasswordField, Screen, T } from '../src/ui/kit';

const friendly = (m: string) => {
  const s = m.toLowerCase();
  if (s.includes('invalid login')) return 'Wrong email or password.';
  if (s.includes('email not confirmed')) return 'Please confirm your email first — open the link we sent you, then log in.';
  if (s.includes('already registered') || s.includes('already been registered')) return 'This email is already registered. Please log in.';
  if (s.includes('database error saving new user') || s.includes('duplicate') || s.includes('phone')) return 'This mobile number or email is already registered. Please log in, or use a different number.';
  if (s.includes('rate limit') || s.includes('too many')) return 'Too many attempts. Please wait a few minutes and try again.';
  if (s.includes('network') || s.includes('fetch')) return 'No internet connection. Connect and try again.';
  return m;
};
export default function Auth() {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [f, setF] = useState({ fullName: '', shopName: '', phone: '', email: '', password: '', city: '', language: 'hi' as 'hi' | 'en' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const switchTo = (m: typeof mode) => { setMode(m); setMsg(null); setErrs({}); };

  const submit = async () => {
    setMsg(null); setErrs({});
    setBusy(true);
    try {
      const email = f.email.trim().toLowerCase();
      if (mode === 'reset') {
        if (!/^\S+@\S+\.\S+$/.test(email)) return setErrs({ email: 'Enter your registered email' });
        const { error } = await supabase.auth.resetPasswordForEmail(email);
        // same answer whether or not the email exists, so this cannot be used to discover who has an account
        return setMsg(error && /rate limit/i.test(error.message) ? { t: friendly(error.message) } : { t: 'If this email is registered, a password-reset link is on its way. Check your inbox and spam folder.', ok: true });
      }
      if (mode === 'login') {
        if (!email || !f.password) return setMsg({ t: 'Enter your email and password.' });
        const { error } = await supabase.auth.signInWithPassword({ email, password: f.password });
        if (error) setMsg({ t: friendly(error.message) });
        return;
      }
      const r = registerSchema.safeParse({ ...f, email });
      if (!r.success) { setErrs(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]))); return; }
      const { data, error } = await supabase.auth.signUp({ email: r.data.email, password: r.data.password, options: { data: { full_name: r.data.fullName, shop_name: r.data.shopName, phone: r.data.phone, city: r.data.city, language: r.data.language } } });
      if (error) return setMsg({ t: friendly(error.message) });
      // With "confirm email" on, signUp returns no session: tell the user instead of leaving them on a dead screen.
      if (!data.session) { setMsg({ t: 'Account created. We sent a confirmation link to your email — open it, then come back and log in.', ok: true }); setMode('login'); setF((p) => ({ ...p, password: '' })); }
    } finally { setBusy(false); }
  };
  return (
    <Screen top>
      <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 48, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <T size="xxl" bold>Mandi Khata</T>
        <T muted>{mode === 'login' ? 'Login to continue' : mode === 'register' ? 'Create your shop account' : 'Reset your password'}</T>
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
        <Button label={mode === 'login' ? 'Login' : mode === 'register' ? 'Register' : 'Send reset link'} onPress={submit} loading={busy} />
        {mode === 'login' && <View><Button kind="ghost" label="Forgot password?" onPress={() => switchTo('reset')} /></View>}
        <View><Button kind="ghost" label={mode === 'login' ? 'New here? Register' : 'Have an account? Login'} onPress={() => switchTo(mode === 'login' ? 'register' : 'login')} /></View>
      </ScrollView>
    </Screen>
  );
}
