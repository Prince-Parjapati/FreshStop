import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Application from 'expo-application';
import { supabase } from '../../src/lib/supabase';
import { clearLicence } from '../../src/lib/licence';
import { publicSettings } from '../../src/lib/shop';
import { otaInfo, useOta } from '../../src/lib/ota';
import { deleteAllCloud } from '../../src/lib/cloud';
import { openWhatsApp } from '../../src/lib/share';
import { useSettings, useT } from '../../src/i18n';
import { useTheme } from '../../src/ui/theme';
import { typeMeta } from '../../src/ui/meta';
import { Banner, Card, IconBadge, Screen, T } from '../../src/ui/kit';

type I = keyof typeof Ionicons.glyphMap;
export default function More() {
  const t = useT(); const r = useRouter(); const { lang, setLang } = useSettings(); const { c } = useTheme(); const M = typeMeta(c); const ota = useOta();
  const [wa, setWa] = useState(''); const [upd, setUpd] = useState('');
  useEffect(() => { publicSettings().then((s) => setWa(s.whatsapp ?? '')).catch(() => {}); }, []);
  const checkUpdate = async () => {
    setUpd('Checking…');
    if (otaInfo().enabled) { await ota.check(true); if (useOta.getState().pending) { setUpd('Update downloaded. Restart to apply.'); return; } }
    const { data } = await supabase.from('app_versions').select('*').order('version_code', { ascending: false }).limit(1).maybeSingle();
    const cur = Number(Application.nativeBuildVersion ?? 1);
    if (data && data.version_code > cur) { setUpd(`New version ${data.version_name} available`); Linking.openURL(data.apk_url); } else setUpd('You are up to date');
  };
  const signOut = async () => { await clearLicence(); await supabase.auth.signOut(); };
  const deleteAccount = () => Alert.alert('Delete account?', 'Your subscription and account will be removed from our server and cannot be restored. Your cloud backup is deleted too. Data on this phone stays until you uninstall — export a backup file first if you want to keep it. No refund.', [
    { text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteAllCloud().catch(() => {}); await supabase.rpc('delete_my_account'); await signOut(); } }]);
  const go = (p: string) => () => r.push(p as any);
  const item = (icon: I, tint: string, label: string, onPress: () => void, last = false, danger = false) => (
    <Pressable key={label} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border, opacity: pressed ? 0.7 : 1 })}>
      <IconBadge name={icon} color={tint} size={40} /><Text style={{ flex: 1, color: danger ? c.danger : c.text, fontSize: 16, fontWeight: '600' }}>{label}</Text><Ionicons name="chevron-forward" size={18} color={c.muted} />
    </Pressable>);
  const group = (title: string, rows: React.ReactNode[]) => <View style={{ gap: 8 }}><Text style={{ color: c.muted, fontWeight: '700', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase', marginLeft: 4 }}>{title}</Text><Card style={{ paddingVertical: 4 }}>{rows}</Card></View>;
  return (
    <Screen top><ScrollView contentContainerStyle={{ gap: 18, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
      <T size="xxl" bold>{t('more')}</T>
      {group('Transactions', [item(M.SALE!.icon, M.SALE!.tint, 'Sales / बिक्री', go('/list/sales')), item(M.PURCHASE!.icon, M.PURCHASE!.tint, 'Purchases / खरीद', go('/list/purchases')), item(M.RECEIPT!.icon, M.RECEIPT!.tint, 'Receipts / जमा', go('/list/receipts')), item(M.PAYMENT!.icon, M.PAYMENT!.tint, 'Payments / भुगतान', go('/list/payments'), true)])}
      {group('Books', [item('book', c.tint.slate, t('daybook'), go('/daybook')), item('time', c.tint.claret, 'Outstanding (aging)', go('/outstanding')), item('stats-chart', c.tint.brass, t('reports'), go('/reports'), true)])}
      {group('Stock & masters', [item('leaf', c.tint.plum, t('items'), go('/items')), item('cube', c.tint.umber, t('stock'), go('/stock')), item('file-tray-stacked', c.tint.slate, t('crates'), go('/crates'), true)])}
      {group('Data & security', [item('cloud-upload', c.tint.ink, t('backup'), go('/backup')), item('trash', c.tint.claret, t('recycle'), go('/recycle')), item('storefront', c.tint.brass, t('shop'), go('/shop')), item('lock-closed', c.tint.slate, t('security'), go('/security'), true)])}
      {group('Help & account', [
        item('language', c.tint.ink, `${t('language')}: ${lang === 'hi' ? 'हिन्दी → English' : 'English → हिन्दी'}`, () => setLang(lang === 'hi' ? 'en' : 'hi')),
        item('card', c.tint.brass, 'Subscription', go('/pay')),
        item('chatbubbles', c.tint.slate, t('supportTickets'), go('/support')), ...(wa ? [item('logo-whatsapp', c.tint.ink, t('support'), () => openWhatsApp(wa, 'Hello, I need help with Mandi Khata.'))] : []),
        item('download', c.tint.plum, t('update'), checkUpdate), item('log-out', c.muted, t('logout'), signOut),
        item('person-remove', c.danger, t('deleteAccount'), deleteAccount, true, true)])}
      {!!upd && <Banner text={upd} />}
      {ota.pending && <Pressable accessibilityRole="button" onPress={ota.apply}><Banner text="Update ready — tap here to restart and apply it." /></Pressable>}
      {!!ota.error && <Banner tone="error" text={ota.error} />}
      <T size="xs" muted center>Mandi Khata v{Application.nativeApplicationVersion}{otaInfo().updateId ? ` · ${otaInfo().updateId.slice(0, 8)}` : ''}</T>
    </ScrollView></Screen>
  );
}
