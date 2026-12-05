import { Sentry } from '../src/lib/sentry';
import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '../src/lib/supabase';
import { checkLicence, clearLicence, watchLicence } from '../src/lib/licence';
import { routeFor } from '../src/lib/route';
import { startCloudAutoBackup } from '../src/lib/cloud';
import { getRepo, syncRepoToSession } from '../src/db/expo';
import { hasClaims } from '../src/lib/licence';
import { useApp } from '../src/lib/store';
import { startAutoUpdate } from '../src/lib/ota';
import { useApk } from '../src/lib/apk';
import { Linking } from 'react-native';
import { T, Screen, Button } from '../src/ui/kit';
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
  useEffect(() => { hydrate(); useApk.getState().check(); return startAutoUpdate(); }, []);
  const apk = useApk((s) => s.update);
  const seg = useSegments();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setAuthed(!!data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setAuthed(!!s);
      if (e === 'SIGNED_OUT') { clearLicence(); setGate(null); }
      if (e === 'SIGNED_OUT' || e === 'SIGNED_IN' || e === 'USER_UPDATED') setTimeout(syncRepoToSession, 0);   // deferred: supabase-js deadlocks if its own calls run inside this callback. Never keep one account's books open for the next
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!authed) { setGate(null); return; }
    checkLicence().then(setGate);
    return watchLicence(setGate);   // re-verify on foreground + every 30 min so a block/expiry takes effect without a restart
  }, [authed]);

  // Automatic cloud backup runs only while the app is usable (signed in, subscription/trial live).
  const usable = authed && hasClaims(gate) && (gate.kind === 'OK' || gate.kind === 'WARN');
  useEffect(() => { if (!usable) return; return startCloudAutoBackup(() => getRepo()); }, [usable]);

  useEffect(() => {
    if (!ready) return;
    const to = routeFor({ authed, gate, top: seg[0] as string | undefined });
    if (to) router.replace(to as any);
  }, [ready, authed, gate, seg]);

  if (!ready) return <Screen><T>Loading…</T></Screen>;
  if (apk?.mandatory) return (
    <Screen top style={{ justifyContent: 'center', gap: 16 }}>
      <T size="xl" bold>Update required</T>
      <T muted>Version {apk.name} of Mandi Khata is needed to keep working. Your data on this phone is kept — just install the update over this app.</T>
      <Button label="Download update" onPress={() => Linking.openURL(apk.url)} />
    </Screen>
  );
  return (
    <QueryClientProvider client={qc}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <AppLock><Stack screenOptions={{ headerShown: false, headerShadowVisible: false, headerTintColor: c.text, headerStyle: { backgroundColor: c.bg }, headerTitleStyle: { fontWeight: '700', fontSize: 18 }, contentStyle: { backgroundColor: c.bg } }} /></AppLock>
    </QueryClientProvider>
  );
}

export default Sentry.wrap(Root);
