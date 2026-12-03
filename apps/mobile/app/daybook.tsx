import { useCallback, useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { formatINR } from '@mandimart/shared';
import { today, useRepo } from '../src/lib/useRepo';
import { Button, Card, Empty, Row, Screen, T } from '../src/ui/kit';
import { DatePicker, fmtDMY } from '../src/ui/DatePicker';
import { useTheme } from '../src/ui/theme';
import { typeMeta } from '../src/ui/meta';
import { useT } from '../src/i18n';

export default function DayBook() {
  const repo = useRepo(); const t = useT(); const router = useRouter(); const { c } = useTheme(); const M = typeMeta(c);
  const [date, setDate] = useState(today()); const [d, setD] = useState<any>(null); const [sel, setSel] = useState<Set<string>>(new Set());
  const load = useCallback(async () => { if (repo) { setD(await repo.dayBook(date)); setSel(new Set()); } }, [repo, date]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const ok = d && d.difference === 0;
  const toggle = (id: string) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const del = () => Alert.alert(`Delete ${sel.size} entr${sel.size === 1 ? 'y' : 'ies'}?`, 'They move to the Recycle Bin for 30 days. Balances recalculate automatically.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await repo!.softDeleteMany([...sel]); load(); } }]);
  const by = (type: string) => (d?.rows ?? []).filter((r: any) => r.type === type).reduce((s: number, r: any) => s + r.total_paise, 0);
  return (
    <Screen><Stack.Screen options={{ headerShown: true, title: t('daybook') }} />
      <DatePicker label="Date" value={date} onChange={setDate} />
      {d && <><Card style={{ marginVertical: 12, backgroundColor: c.hero, gap: 10 }}>
        <View style={{ flexDirection: 'row' }}>
          {[['Sales', 'SALE'], ['Purchases', 'PURCHASE'], ['Receipts', 'RECEIPT'], ['Payments', 'PAYMENT']].map(([l, k]) => <View key={k} style={{ flex: 1 }}><T size="xs" color="#FFFFFFB3">{l}</T><T bold color="#fff">{formatINR(by(k!), { decimals: false })}</T></View>)}
        </View>
        <T size="sm" bold color={ok ? c.heroAccent : '#F2B8BE'}>{ok ? '✓ Books balanced' : `✗ Difference ${formatINR(Math.abs(d.difference))}`} · Dr {formatINR(d.totalDebit, { decimals: false })} / Cr {formatINR(d.totalCredit, { decimals: false })}</T></Card>
        {sel.size > 0 && <View style={{ marginBottom: 10 }}><Button kind="danger" icon="trash" label={`Delete (${sel.size})`} onPress={del} /></View>}
        <FlatList data={d.rows} keyExtractor={(r: any) => r.id} contentContainerStyle={{ gap: 10, paddingBottom: 40 }} ListEmptyComponent={<Empty text={`No entries for ${fmtDMY(date)}.`} />}
          renderItem={({ item: r }: any) => { const m = M[r.type] ?? M.SALE!; return <Row icon={m.icon} tint={m.tint} title={r.party_name ?? r.narration ?? r.type} sub={`${r.voucher_no} · ${r.type}${r.mode ? ' · ' + r.mode : ''}`} selected={sel.has(r.id)}
            onLongPress={() => toggle(r.id)} onPress={() => (sel.size ? toggle(r.id) : r.type !== 'EXPENSE' && router.push({ pathname: '/txn/[id]', params: { id: r.id } } as any))} right={<T bold>{formatINR(r.total_paise)}</T>} />; }} /></>}
    </Screen>
  );
}
