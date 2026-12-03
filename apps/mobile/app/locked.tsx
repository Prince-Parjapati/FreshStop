import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../src/lib/supabase';
import { checkLicence, clearLicence } from '../src/lib/licence';
import { useApp } from '../src/lib/store';
import { Banner, Button, Screen, T } from '../src/ui/kit';
import { useState } from 'react';
import { Linking } from 'react-native';
import { publicSettings } from '../src/lib/shop';

const MSG: Record<string, string> = {
  BLOCKED: 'Your account is blocked. Please contact support.',
  EXPIRED: 'Your subscription has expired. Renew to continue.',
  LOCKED_OFFLINE: 'Please connect to the internet once to verify your subscription.',
  CLOCK_TAMPER: 'This phone’s date or time looks wrong. Set it to automatic and connect to the internet to continue.',
  DEVICE_LIMIT: 'This subscription is active on another phone. To move it to this phone, ask support to reset your device — it takes a minute.',
};
export default function Locked() {
  const { gate, setGate } = useApp(); const router = useRouter(); const [busy, setBusy] = useState(false); const [still, setStill] = useState(false);
  const retry = async () => { setBusy(true); const g = await checkLicence(); setGate(g); setStill(g.kind !== 'OK' && g.kind !== 'WARN'); setBusy(false); };
  const whatsapp = async () => { const s = await publicSettings().catch(() => ({} as any)); if (s.whatsapp) Linking.openURL(`https://wa.me/${s.whatsapp}?text=${encodeURIComponent('Hello, I need help with my Mandi Khata account.')}`); };
  return (
    <Screen top style={{ justifyContent: 'center', gap: 16 }}>
      <T size="xl" bold>App locked</T><T muted>{MSG[gate?.kind ?? ''] ?? 'Verification needed.'}</T>
      {still && <Banner tone="error" text="Still locked. Check your internet connection and try again." />}
      <Button label="Retry" onPress={retry} loading={busy} />
      <Button kind="ghost" icon="logo-whatsapp" label="Contact support" onPress={whatsapp} />
      <Button kind="ghost" icon="cloud-upload" label="Back up my data" onPress={() => router.push('/backup' as any)} />
      <View><Button kind="ghost" label="Logout" onPress={async () => { await clearLicence(); await supabase.auth.signOut(); }} /></View>
    </Screen>
  );
}
