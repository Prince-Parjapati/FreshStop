import { useCallback, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Application from 'expo-application';
import { formatINR } from '@mandimart/shared';
import { useApp } from '../../src/lib/store';
import { hasClaims, trialInfo } from '../../src/lib/licence';
import { today, useRepo } from '../../src/lib/useRepo';
import { supabase } from '../../src/lib/supabase';
import { publicSettings } from '../../src/lib/shop';
import { lastBackupAt } from '../../src/lib/backupMeta';
import { useOta } from '../../src/lib/ota';
import { useApk } from '../../src/lib/apk';
import { cloudCopyExists } from '../../src/lib/cloud';
import { reminderText } from '../../src/lib/slip';
import { openWhatsApp } from '../../src/lib/share';
import { useSettings, useT } from '../../src/i18n';
import { useTheme } from '../../src/ui/theme';
import { typeMeta } from '../../src/ui/meta';
import { fmtDMY } from '../../src/ui/DatePicker';
import { Banner, Card, IconBadge, Row, Section, T, useTopInset } from '../../src/ui/kit';

type I = keyof typeof Ionicons.glyphMap;
const greeting = (hi: boolean) => { const h = new Date().getHours(); return h < 12 ? (hi ? 'सुप्रभात' : 'Good morning') : h < 17 ? (hi ? 'नमस्ते' : 'Good afternoon') : (hi ? 'शुभ संध्या' : 'Good evening'); };

export default function Home() {
  const router = useRouter(); const repo = useRepo(); const gate = useApp((s) => s.gate); const t = useT(); const { hide, lang } = useSettings(); const { c } = useTheme(); const topInset = useTopInset();
  const ota = useOta(); const apk = useApk(); 
  const [ann, setAnn] = useState<any[]>([]); const [maint, setMaint] = useState(false); const [shop, setShop] = useState(''); const [needBackup, setNeedBackup] = useState(false); const [cloudFound, setCloudFound] = useState(false);
  const [d, setD] = useState<any>(null); const [rows, setRows] = useState<any[]>([]); const [recent, setRecent] = useState<any[]>([]); const [ref, setRef] = useState(false);
  const load = useCallback(async () => { if (!repo) return; setRef(true);
    try {
      const [cn, co, bk] = await Promise.all([repo.counts(), repo.company(), lastBackupAt()]);
      // a phone with no data of its own but an account that has a cloud copy = a new phone: offer the restore
      if (cn.vouchers === 0 && cn.parties === 0 && cn.items === 0) cloudCopyExists().then(setCloudFound); else setCloudFound(false);
      setShop(co?.name ?? ''); setNeedBackup(cn.vouchers >= 5 && (!bk || Date.now() - bk > 7 * 86400000));
      setD(await repo.dashboard(today())); setRows(await repo.outstanding(today())); setRecent((await repo.dayBook(today())).rows.slice(0, 6));
      // network-only extras: never block the books on connectivity
      Promise.all([publicSettings(), supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(3)]).then(([st, an]) => {
        setAnn(an.data ?? []); setMaint(st.maintenance === true || st.maintenance === 'true');
      }, () => {});
      supabase.rpc('heartbeat', { p_version: Application.nativeApplicationVersion ?? '1', p_vouchers: cn.vouchers, p_parties: cn.parties, p_items: cn.items, p_backup: bk ? new Date(bk).toISOString() : null }).then(() => {}, () => {});
    } catch {} setRef(false); }, [repo]);
  useFocusEffect(useCallback(() => { load(); ota.check(); }, [load]));
  // the hero is dark in both themes, so the clock/battery must be light while Home is focused
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const money = (v: number, dec = false) => (hide ? '₹ ••••' : formatINR(v, { decimals: dec }));
  const go = (to: string, params?: object) => () => router.push((params ? { pathname: to, params } : to) as any);
  const hi = lang === 'hi'; const M = typeMeta(c);
  const tile = (icon: I, tint: string, label: string, to: string, params?: object) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={go(to, params)} style={({ pressed }) => ({ width: '23%', alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
      <IconBadge name={icon} color={tint} size={54} /><Text numberOfLines={1} style={{ color: c.text, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </Pressable>);
  const notice = (icon: I, title: string, sub: string, onPress: () => void, urgent = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={{ backgroundColor: urgent ? c.danger : c.hero, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconBadge name={icon} color="#fff" size={40} />
      <View style={{ flex: 1 }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{title}</Text><Text style={{ color: '#FFFFFFCC', fontSize: 12 }}>{sub}</Text></View>
      <Ionicons name="chevron-forward" size={20} color="#fff" />
    </Pressable>);
  const tr = trialInfo(gate);
  const exp = hasClaims(gate) && gate.claims.status === 'ACTIVE' && gate.claims.exp ? Math.ceil((gate.claims.exp * 1000 - Date.now()) / 86400000) : null;
  const dateLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {focused && <StatusBar style="light" />}
      <ScrollView refreshControl={<RefreshControl refreshing={ref} onRefresh={load} tintColor={c.accent} />} contentContainerStyle={{ paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={{ backgroundColor: c.hero, paddingTop: topInset + 20, paddingHorizontal: 20, paddingBottom: 64, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', right: -40, top: -30, width: 180, height: 180, borderRadius: 90, backgroundColor: '#FFFFFF0D' }} />
          <View style={{ position: 'absolute', left: -50, bottom: -60, width: 160, height: 160, borderRadius: 80, backgroundColor: '#FFFFFF08' }} />
          <Text style={{ color: c.heroAccent, fontSize: 13, fontWeight: '600' }}>{greeting(hi)} · {dateLabel}</Text>
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: 22, fontWeight: '700', marginTop: 2 }}>{shop || 'Mandi Khata'}</Text>
          <Text style={{ color: '#FFFFFFB3', fontSize: 13, marginTop: 18 }}>{t('cashbank')}</Text>
          <Text accessibilityLabel={`${t('cashbank')} ${d ? money(d.cashBalance) : ''}`} style={{ color: '#fff', fontSize: 38, fontWeight: '700', letterSpacing: -0.8, fontVariant: ['tabular-nums'] }}>{d ? money(d.cashBalance) : '—'}</Text>
          {!!d && !hide && <Text style={{ color: '#FFFFFFB3', fontSize: 12, marginTop: 2 }}>Cash {formatINR(d.cash, { decimals: false })} · Bank {formatINR(d.bank, { decimals: false })}</Text>}
        </View>
        <View style={{ paddingHorizontal: 16, marginTop: -44, gap: 16 }}>
          {maint && <Banner tone="error" text="Server maintenance in progress. The app works offline." />}
          {apk.update && !apk.dismissed && notice('download', `New version ${apk.update.name} available`, 'Tap to download and install it over this app. Your data is kept.', () => { Linking.openURL(apk.update!.url); apk.dismiss(); })}
          {ota.pending && notice('refresh', 'Update ready', 'Tap to restart and apply the latest improvements.', ota.apply)}
          {ann.map((a) => <Banner key={a.id} text={`${a.title}: ${a.body}`} />)}
          {tr && notice('time', tr.daysLeft <= 1 ? 'Free trial ends today' : `Free trial: ${tr.daysLeft} days left`, 'Subscribe (yearly) to keep using Mandi Khata after the trial.', go('/pay'), tr.daysLeft <= 1)}
          {exp !== null && exp <= 30 && exp >= 0 && notice('time', exp === 0 ? 'Subscription ends today' : `Subscription ends in ${exp} day${exp === 1 ? '' : 's'}`, 'Tap to renew for another year.', go('/pay'), exp <= 7)}
          {hasClaims(gate) && gate.kind === 'WARN' && <Banner text={`Connect to the internet within ${gate.daysLeft} days to keep the app active.`} />}
          {cloudFound && notice('cloud-download', 'Your data is saved in the cloud', 'Tap to restore your books on this phone.', go('/backup'), true)}
          {needBackup && notice('cloud-upload', 'Back up your data', 'Turn on cloud backup so your books survive a lost or changed phone.', go('/backup'))}

          {/* Today */}
          <Card style={{ flexDirection: 'row', paddingVertical: 16 }}>
            {[[t('sales'), d?.todaySales, '/list/sales'], [t('receipts'), d?.todayReceipts, '/list/receipts'], [t('payments'), d?.todayPayments, '/list/payments']].map(([l, v, to], i) => (
              <Pressable key={i} onPress={go(to as string)} style={{ flex: 1, alignItems: 'center', borderLeftWidth: i ? 1 : 0, borderLeftColor: c.border }}>
                <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600' }}>{t('today')} · {l as string}</Text>
                <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', marginTop: 4 }}>{d ? money(v as number) : '—'}</Text>
              </Pressable>))}
          </Card>

          <Section title={hi ? 'बकाया सारांश' : 'Balances'} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Pressable onPress={go('/outstanding')} style={{ flex: 1 }}><Card style={{ gap: 4, borderLeftWidth: 3, borderLeftColor: c.tint.ink }}><T size="xs" muted>{hi ? 'लेना' : 'To receive'}</T><T size="xl" bold>{d ? money(d.receivables) : '—'}</T></Card></Pressable>
            <Pressable onPress={go('/outstanding', { tab: 'SUPPLIER' })} style={{ flex: 1 }}><Card style={{ gap: 4, borderLeftWidth: 3, borderLeftColor: c.danger }}><T size="xs" muted>{hi ? 'देना' : 'To pay'}</T><T size="xl" bold color={c.danger}>{d ? money(d.payables) : '—'}</T></Card></Pressable>
          </View>

          <Section title="Quick actions" />
          <Card style={{ gap: 18 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {tile(M.SALE!.icon, M.SALE!.tint, 'Sale', '/(tabs)/entry', { kind: 'SALE' })}{tile(M.PURCHASE!.icon, M.PURCHASE!.tint, 'Purchase', '/(tabs)/entry', { kind: 'PURCHASE' })}{tile(M.RECEIPT!.icon, M.RECEIPT!.tint, 'Receipt', '/(tabs)/entry', { kind: 'RECEIPT' })}{tile(M.PAYMENT!.icon, M.PAYMENT!.tint, 'Payment', '/(tabs)/entry', { kind: 'PAYMENT' })}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {tile('book', c.tint.slate, 'Day Book', '/daybook')}{tile('time', c.tint.claret, 'Outstanding', '/outstanding')}{tile('leaf', c.tint.plum, 'Items', '/items')}{tile('stats-chart', c.tint.brass, 'Reports', '/reports')}
            </View>
          </Card>

          <Section title={hi ? 'आज की एंट्री' : "Today's activity"} action="Day book" onAction={go('/daybook')} />
          {!recent.length && <Card style={{ alignItems: 'center', gap: 6 }}><Ionicons name="document-text-outline" size={34} color={c.muted} /><T bold>No entries yet today</T><T size="sm" muted>Tap + to record your first sale.</T></Card>}
          {recent.map((r) => { const m = M[r.type] ?? M.SALE!; return (
            <Row key={r.id} icon={m.icon} tint={m.tint} title={r.party_name ?? r.narration ?? m.label} sub={`${m.label} · ${r.voucher_no}`} onPress={() => r.type !== 'EXPENSE' && router.push({ pathname: '/txn/[id]', params: { id: r.id } } as any)} right={<T bold>{money(r.total_paise, true)}</T>} />); })}

          <Section title={t('outstanding')} action="See all" onAction={go('/outstanding')} />
          {!rows.length && <Card style={{ alignItems: 'center', gap: 6 }}><Ionicons name="checkmark-circle" size={36} color={c.accent} /><T bold>No dues pending</T><T size="sm" muted>All customers are settled.</T></Card>}
          {rows.slice(0, 5).map((r) => (
            <Row key={r.partyId} icon="person" tint={c.tint.claret} title={r.name} sub={r.b90p > 0 ? `${formatINR(r.b90p, { decimals: false })} older than 90 days` : r.oldest ? `Since ${fmtDMY(r.oldest).slice(0, 5)}` : 'Opening balance'}
              onPress={go(`/ledger/${r.partyId}`)} right={<View style={{ alignItems: 'flex-end', gap: 4 }}><T bold>{money(r.total)}</T>
                <Pressable accessibilityLabel={`WhatsApp reminder to ${r.name}`} hitSlop={10} onPress={() => openWhatsApp(r.phone, reminderText(r.name, r.total, shop || 'Mandi Khata', hi))}><Ionicons name="logo-whatsapp" size={22} color={c.tint.ink} /></Pressable></View>} />))}
        </View>
      </ScrollView>
    </View>
  );
}
