import { Sentry } from '../src/lib/sentry';
import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '../src/lib/supabase';
import { checkLicence, clearLicence, hasClaims, trialInfo, watchLicence } from '../src/lib/licence';
import { useApp } from '../src/lib/store';
import { useOta } from '../src/lib/ota';
import { T, Screen } from '../src/ui/kit';
import AppLock from '../src/ui/AppLock';
import { useSettings } from '../src/i18n';
import { useTheme } from '../src/ui/theme';

const qc = new QueryClient();
function Root() {
  const { c, dark } = useTheme();
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const { gate, setGate } = useApp();
  const router = useRouter(); const hydrate = useSettings((s) => s.hydrate);
  useEffect(() => { hydrate(); useOta.getState().check(); }, []);
  const seg = useSegments();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setAuthed(!!data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setAuthed(!!s);
      if (e === 'SIGNED_OUT') { clearLicence(); setGate(null); }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!authed) { setGate(null); return; }
    checkLicence().then(setGate);
    return watchLicence(setGate);   // re-verify on foreground + every 30 min so a block/expiry takes effect without a restart
  }, [authed]);

  useEffect(() => {
    if (!ready) return;
    const top = seg[0] as string | undefined;
    if (!authed) { if (top !== 'auth') router.replace('/auth'); return; }
    if (!gate) return;
    // Users can always reach their own data: backing up is allowed even while locked.
    if (top === 'backup' && gate.kind !== 'OK' && gate.kind !== 'WARN') return;
    const ok = hasClaims(gate) && (gate.kind === 'OK' || gate.kind === 'WARN');
    if (ok) {
      const trial = !!trialInfo(gate);
      const renewSoon = gate.claims.exp != null && gate.claims.exp * 1000 - Date.now() < 30 * 86400000;
      if (top === 'auth' || top === 'locked' || (top === 'pay' && !trial && !renewSoon)) router.replace('/(tabs)');
    } else if (gate.kind === 'NO_LICENCE' || gate.kind === 'EXPIRED') { if (top !== 'pay') router.replace('/pay'); }   // trial ended OR yearly subscription lapsed: pay/renew
    else if (top !== 'locked') router.replace('/locked');
  }, [ready, authed, gate, seg]);

  if (!ready) return <Screen><T>Loading…</T></Screen>;
  return (
    <QueryClientProvider client={qc}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <AppLock><Stack screenOptions={{ headerShown: false, headerShadowVisible: false, headerTintColor: c.text, headerStyle: { backgroundColor: c.bg }, headerTitleStyle: { fontWeight: '700', fontSize: 18 }, contentStyle: { backgroundColor: c.bg } }} /></AppLock>
    </QueryClientProvider>
  );
}

export default Sentry.wrap(Root);
