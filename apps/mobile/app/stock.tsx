import { useCallback, useState } from 'react';
import { KScroll as ScrollView } from '../src/ui/kit';
import { View } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { today, useRepo } from '../src/lib/useRepo';
import { evaluateMath } from '@mandimart/shared';
import { Banner, Button, Card, Field, NumberField, Screen, T } from '../src/ui/kit';
import { useTheme } from '../src/ui/theme';
export default function Stock() {
  const { c } = useTheme(); const repo = useRepo(); const [rows, setRows] = useState<any[]>([]); const [item, setItem] = useState(''); const [qty, setQty] = useState(''); const [note, setNote] = useState(''); const [msg, setMsg] = useState<{ t: string; e?: boolean } | null>(null);
  const load = useCallback(async () => { if (repo) setRows(await repo.stock()); }, [repo]); useFocusEffect(useCallback(() => { load(); }, [load]));
  return (
    <Screen style={{ paddingTop: 40 }}><Stack.Screen options={{ headerShown: true, title: 'Stock & Wastage' }} /><ScrollView contentContainerStyle={{ gap: 10 }}>
      <Card style={{ gap: 8 }}><T bold>Record wastage / spoilage</T><Field label="Item" value={item} onChangeText={setItem} /><NumberField label="Qty lost (KG)" value={qty} onChangeText={setQty} /><Field label="Note" value={note} onChangeText={setNote} />
        {msg && <Banner tone={msg.e ? 'error' : 'warn'} text={msg.t} />}
        <Button label="Save wastage" onPress={async () => { try { if (!item.trim()) throw new Error('Enter item'); if (!(evaluateMath(qty) > 0)) throw new Error('Enter a quantity greater than zero'); await repo!.addWastage({ itemName: item, qty: evaluateMath(qty), date: today(), note }); setItem(''); setQty(''); setNote(''); setMsg({ t: 'Saved' }); load(); } catch (e: any) { setMsg({ t: e.message, e: true }); } }} /></Card>
      <T size="lg" bold>Current stock (bought − sold − wasted)</T>
      {!rows.length && <T muted>No stock movement yet.</T>}
      {rows.map((r) => <Card key={r.item_name + r.unit} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><View><T bold>{r.item_name}</T><T size="xs" muted>In {r.bought} · Out {r.sold} · Waste {r.wasted}</T></View><T size="lg" bold color={r.stock < 0 ? c.danger : undefined}>{r.stock} {r.unit}</T></Card>)}
    </ScrollView></Screen>
  );
}
