import { useCallback, useEffect, useRef, useState } from 'react';
import { KScroll as ScrollView } from '../../src/ui/kit';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { evaluateMath, formatINR, purchaseNet, saleNet, type PurchaseMode } from '@mandimart/shared';
import { today, useRepo } from '../../src/lib/useRepo';
import { Amount, Banner, Button, Card, Chip, ChipRow, Field, NumberField, Screen, T } from '../../src/ui/kit';
import { DatePicker } from '../../src/ui/DatePicker';
import { Picker } from '../../src/ui/Picker';
import { useTheme } from '../../src/ui/theme';
import { useT } from '../../src/i18n';
import { blankLine as blank, nextLine, type Line } from '../../src/lib/entryLine';

type Kind = 'SALE' | 'PURCHASE' | 'RECEIPT' | 'PAYMENT' | 'EXPENSE';
type Mode = 'CASH' | 'UPI' | 'BANK' | 'CHEQUE' | 'NEFT';
const UNITS = ['KG', 'PCS', 'BAG', 'DZN', 'CRATE'];
const MODES: Mode[] = ['CASH', 'UPI', 'BANK', 'CHEQUE', 'NEFT'];
const r2 = (n: number) => (Math.round(n * 100) / 100).toString();
const paise = (s: string) => Math.round(evaluateMath(s) * 100);
/** Commission % is plain arithmetic, exactly like MandiMart: "5+2" is 7%, "-3" deducts 3%. */
const pct = (s: string) => evaluateMath(s);

export default function Entry() {
  const repo = useRepo(); const { c } = useTheme(); const t = useT(); const router = useRouter();
  const { edit, dup, kind: kindParam, party: partyParam } = useLocalSearchParams<{ edit?: string; dup?: string; kind?: Kind; party?: string }>();
  const [kind, setKind] = useState<Kind>('SALE'); const [parties, setParties] = useState<any[]>([]); const [items, setItems] = useState<any[]>([]); const [party, setParty] = useState('');
  const [lines, setLines] = useState<Line[]>([blank()]); const [amt, setAmt] = useState(''); const [mode, setMode] = useState<Mode>('CASH'); const [cat, setCat] = useState('');
  const [bank, setBank] = useState(''); const [chequeNo, setChequeNo] = useState(''); const [chequeDate, setChequeDate] = useState(today()); const [utr, setUtr] = useState(''); const [narr, setNarr] = useState('');
  const [date, setDate] = useState(today()); const [editId, setEditId] = useState<string | null>(null); const [pmode, setPmode] = useState<PurchaseMode>('ADD');
  const fromParam = useRef(false); const resetRef = useRef<() => void>(() => {});   // true while the form holds an entry opened for edit / duplicate
  const [prev, setPrev] = useState(0); const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null); const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!repo) return;
    repo.listAccounts().then(setParties); repo.listItems().then(setItems);
    repo.company().then((co) => setPmode((co?.purchase_mode ?? 'ADD') as PurchaseMode));
  }, [repo]));
  useEffect(() => { if (kindParam && !edit && !dup) setKind(kindParam); if (partyParam && !edit && !dup) setParty(partyParam); }, [kindParam, partyParam, edit, dup]);

  // previous balance of the selected party (before the entry being edited, else current)
  useEffect(() => {
    if (!repo || !party) { setPrev(0); return; }
    (editId ? repo.balanceBefore(editId) : repo.balance(party)).then(setPrev);
  }, [repo, party, editId, kind]);

  useEffect(() => {
    const id = edit || dup; if (!repo || !id) return;
    (async () => {
      const tx = await repo.getTransaction(id); if (!tx) return;
      fromParam.current = true;
      setKind(tx.type); setParty(tx.party_id ?? ''); setDate(dup ? today() : tx.date); setEditId(edit ? id : null); setNarr(tx.narration ?? '');
      if (tx.type === 'SALE' || tx.type === 'PURCHASE') setLines((await repo.billItems(id)).map((b: any) => ({ itemName: b.item_name, qty: String(b.qty), unit: b.unit, rate: r2(b.rate_paise / 100), total: r2(b.gross_paise / 100), com: b.commission_pct ? String(b.commission_pct) : '', del: b.delivery_paise ? r2(b.delivery_paise / 100) : '' })));
      else { setAmt(r2(tx.total_paise / 100)); setMode((tx.mode as Mode) ?? 'CASH'); setBank(tx.bank_name ?? ''); setChequeNo(tx.cheque_no ?? ''); setChequeDate(tx.cheque_date ?? today()); setUtr(tx.ref_no ?? ''); }
    })();
  }, [repo, edit, dup]);

  const bill = kind === 'SALE' || kind === 'PURCHASE';
  const calc = lines.map((l) => {
    // the Total field is the exact line amount (typing a total back-solves the rate but never changes the total by a paisa)
    const g = Math.max(0, paise(l.total)); const b = { gross: g, commissionPct: pct(l.com), delivery: paise(l.del) };
    return { g, net: kind === 'SALE' ? saleNet(b) : purchaseNet(b, pmode) };
  });
  const gross = calc.reduce((s, x) => s + x.g, 0), net = calc.reduce((s, x) => s + x.net, 0);
  const party_ = parties.find((p) => p.id === party);
  const after = kind === 'SALE' ? prev + net : kind === 'PURCHASE' ? prev - net : kind === 'RECEIPT' ? prev - paise(amt) : kind === 'PAYMENT' ? prev + paise(amt) : prev;
  const overLimit = kind === 'SALE' && party_?.credit_limit_paise && after > party_.credit_limit_paise;

  // qty/rate drive total; editing total back-solves rate (as in the original app)
  const setLine = (i: number, k: keyof Line, v: string) => setLines((ls) => ls.map((l, j) => {
    if (j !== i) return l;
    const n = { ...l, [k]: v };
    const q = evaluateMath(n.qty), rate = evaluateMath(n.rate), tot = evaluateMath(n.total);
    // identical to MandiMart: rate -> total; total -> rate; qty re-prices from the rate, or back-solves the rate when only a total exists
    if (k === 'rate') n.total = q > 0 && rate > 0 ? r2(q * rate) : '';
    else if (k === 'total') n.rate = q > 0 && tot > 0 ? r2(tot / q) : '';
    else if (k === 'qty') { if (rate > 0) n.total = q > 0 ? r2(q * rate) : ''; else if (tot > 0) n.rate = q > 0 ? r2(tot / q) : ''; }
    return n;
  }));
  const patchLine = (i: number, p: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const pickParty = (id: string) => { setParty(id); const p = parties.find((x) => x.id === id); if (p?.default_commission_pct && !lines.some((l) => l.itemName)) setLines((ls) => ls.map((l) => ({ ...l, com: String(p.default_commission_pct) }))); };
  /**
   * Choosing an item fills the rate ONLY from a price the user actually set: this party's last rate for this item on the same kind of bill,
   * else the item's own default rate. An item with neither starts with an empty rate: nothing is guessed, and a price left over from the
   * item previously on this line is cleared (before, switching items kept the old item's rate and total). Commission is never auto-filled
   * from an earlier bill: it comes from what you type, or the party's own default.
   */
  const pickItem = async (i: number, name: string, unit?: string, defRate?: number) => {
    const last = party ? await repo!.lastRate(party, name, kind === 'SALE' || kind === 'PURCHASE' ? kind : undefined) : null;
    const rate = last?.rate_paise || defRate || 0;
    setLines((ls) => ls.map((l, j) => {
      if (j !== i) return l;
      const q = evaluateMath(l.qty);
      const switched = !!l.itemName && l.itemName.trim().toLowerCase() !== name.trim().toLowerCase();
      const n: Line = { ...l, itemName: name, ...(unit ? { unit } : {}) };
      if (rate) { n.rate = r2(rate / 100); n.total = q > 0 ? r2((q * rate) / 100) : ''; }
      else if (switched) { n.rate = ''; n.total = ''; }
      return n;
    }));
  };
  const reset = () => { fromParam.current = false; setLines([blank()]); setAmt(''); setCat(''); setEditId(null); setDate(today()); setNarr(''); setUtr(''); setChequeNo(''); setBank(''); setChequeDate(today()); setMode('CASH'); setParty(''); setPrev(0); router.setParams({ edit: undefined, dup: undefined, kind: undefined, party: undefined } as any); };

  resetRef.current = reset;
  // Leaving the screen while an entry opened for edit / duplicate is still on it: drop it, so the next visit starts clean instead of showing those values.
  useFocusEffect(useCallback(() => () => { if (fromParam.current) resetRef.current(); }, []));

  const save = async () => {
    if (!repo || saving) return; setSaving(true);
    try {
      if (kind !== 'EXPENSE' && !party) throw new Error('Select a party');
      let r;
      if (bill) {
        const ls = lines.filter((l) => l.itemName.trim() || l.qty || l.rate);
        if (!ls.length || ls.some((l) => !l.itemName.trim() || !(evaluateMath(l.qty) > 0) || !(paise(l.total) > 0))) throw new Error('Enter item, qty and rate (or total) on every line');
        if (ls.some((l) => Math.abs(pct(l.com)) > 100)) throw new Error('Commission cannot exceed 100%');
        const payload = { partyId: party, date, narration: narr || undefined, lines: ls.map((l) => ({ itemName: l.itemName.trim(), qty: evaluateMath(l.qty), unit: l.unit, ratePaise: paise(l.rate), grossPaise: paise(l.total), commissionPct: pct(l.com), deliveryPaise: paise(l.del) })) };
        // an item typed on the fly is created WITHOUT a default rate (the rate on this bill belongs to this bill / this party, not to the item)
        for (const l of ls) if (!items.some((x) => x.name.toLowerCase() === l.itemName.trim().toLowerCase())) await repo.addItem({ name: l.itemName.trim(), unit: l.unit });
        r = editId ? await repo.editBill(editId, payload) : kind === 'SALE' ? await repo.createSale(payload) : await repo.createPurchase(payload);
      } else if (kind === 'EXPENSE') {
        if (!(evaluateMath(amt) > 0)) throw new Error('Enter amount');
        r = await repo.createExpense({ date, amountPaise: paise(amt), category: cat || 'Kharcha' });
      } else {
        if (!(evaluateMath(amt) > 0)) throw new Error('Enter amount');
        if (mode === 'CHEQUE' && !chequeNo.trim()) throw new Error('Enter cheque number');
        const v = { partyId: party, date, amountPaise: paise(amt), mode, narration: narr || undefined, refNo: utr || undefined, bankName: bank || undefined, chequeNo: chequeNo || undefined, chequeDate: mode === 'CHEQUE' ? chequeDate : undefined };
        r = editId ? await repo.editCashVoucher(editId, v) : await repo.createCashVoucher({ kind, ...v, cleared: mode !== 'CHEQUE' });
      }
      const id = r.id; const k = kind; const wasEdit = !!editId;
      setMsg({ t: `${wasEdit ? 'Updated' : 'Saved'} ${r.voucherNo}` }); reset(); repo.listItems().then(setItems);
      if (k !== 'EXPENSE') router.push({ pathname: '/txn/[id]', params: { id } } as any);
    } catch (e: any) { setMsg({ t: e.message, err: true }); } finally { setSaving(false); }
  };
  const chip = (k: Kind, l: string) => <Chip key={k} label={l} on={kind === k} onPress={() => !editId && setKind(k)} />;
  const partyType = kind === 'PURCHASE' || kind === 'PAYMENT' ? 'SUPPLIER' : 'CUSTOMER';
  const partyOpts = [...parties].sort((a, b) => (a.type === partyType ? -1 : 1) - (b.type === partyType ? -1 : 1)).map((p) => ({ id: p.id, title: p.name_hi ? `${p.name} (${p.name_hi})` : p.name, sub: `${p.type === 'CUSTOMER' ? 'Customer' : 'Supplier'}${p.phone ? ' · ' + p.phone : ''}`, right: formatINR(Math.abs(p.balance)) + (p.balance > 0 ? ' Dr' : p.balance < 0 ? ' Cr' : '') }));
  return (
    <Screen top><ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 110 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <T size="xl" bold>{editId ? 'Edit entry' : t('entry')}</T>
      <ChipRow>{chip('SALE', 'Sale')}{chip('PURCHASE', 'Purchase')}{chip('RECEIPT', 'Receipt')}{chip('PAYMENT', 'Payment')}{chip('EXPENSE', 'Kharcha')}</ChipRow>
      <DatePicker label="Date" value={date} onChange={setDate} maxDate={today()} />
      {kind !== 'EXPENSE' && <>
        <Picker label={partyType === 'SUPPLIER' ? 'Supplier / Farmer' : 'Customer'} placeholder="Select party" value={party} options={partyOpts} onSelect={(o) => pickParty(o.id)} onAdd={(q) => router.push({ pathname: '/party-form', params: { type: partyType, name: q, back: '1', kind } } as any)} addLabel="+ New party" />
        {!!party && <Card style={{ gap: 2 }}><T size="sm" muted>Previous balance</T><Amount paise={prev} bold /></Card>}
      </>}
      {bill ? <>
        {lines.map((l, i) => (
          <Card key={i} style={{ gap: 8 }}>
            <Picker label={`Item ${i + 1}`} placeholder="Select item" value={items.find((x) => x.name.toLowerCase() === l.itemName.toLowerCase())?.id}
              options={items.map((x) => ({ id: x.id, title: x.name_hi ? `${x.name} (${x.name_hi})` : x.name, sub: x.unit, right: x.default_rate_paise ? '₹' + r2(x.default_rate_paise / 100) : '' }))}
              onSelect={(o) => { const m = items.find((x) => x.id === o.id); pickItem(i, m.name, m.unit, m.default_rate_paise); }}
              onAdd={async (q) => { if (!q) return; if (!items.some((x) => x.name.toLowerCase() === q.toLowerCase())) { await repo!.addItem({ name: q, unit: l.unit }); setItems(await repo!.listItems()); } pickItem(i, q); }} addLabel="+ New item" />
            {!!l.itemName && <T size="sm" muted>{l.itemName}</T>}
            <ChipRow>{UNITS.map((u) => <Chip key={u} label={u} on={l.unit === u} onPress={() => patchLine(i, { unit: u })} />)}</ChipRow>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><NumberField label="Qty" value={l.qty} onChangeText={(v) => setLine(i, 'qty', v)} placeholder="0" /></View>
              <View style={{ flex: 1 }}><NumberField label="Rate ₹" value={l.rate} onChangeText={(v) => setLine(i, 'rate', v)} placeholder="0" /></View>
            </View>
            <NumberField label="Total amount ₹ (edit to change rate)" value={l.total} onChangeText={(v) => setLine(i, 'total', v)} placeholder="0" />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><NumberField mode="percent" label="Commission %" value={l.com} onChangeText={(v) => patchLine(i, { com: v })} placeholder="0" /></View>
              <View style={{ flex: 1 }}><NumberField label="Delivery ₹" value={l.del} onChangeText={(v) => patchLine(i, { del: v })} placeholder="0" /></View>
            </View>
            <T muted>Line total: {formatINR(calc[i]!.net)}</T>
            {lines.length > 1 && <Button kind="ghost" label="Remove line" onPress={() => setLines((ls) => ls.filter((_, j) => j !== i))} />}
          </Card>))}
        <Button kind="ghost" label="+ Add item" onPress={() => setLines((ls) => [...ls, nextLine(party_)])} />
        <Card style={{ gap: 2, backgroundColor: c.hero }}><T size="xs" color="#FFFFFFB3">Gross {formatINR(gross)}</T><T size="xs" color="#FFFFFFB3">{kind === 'SALE' ? 'Bill total' : pmode === 'ADD' ? 'Purchase total' : 'Net payable'}</T><T size="xxl" bold color="#fff">{formatINR(net)}</T>
          {!!party && <T size="sm" color="#FFFFFFCC">Balance after: {formatINR(Math.abs(after))} {after > 0 ? 'Dr' : after < 0 ? 'Cr' : ''}</T>}</Card>
        {overLimit && <Banner text={`Credit limit ${formatINR(party_.credit_limit_paise)} will be exceeded.`} />}
      </> : <>
        <NumberField label="Amount ₹" value={amt} onChangeText={setAmt} />
        {kind === 'EXPENSE' ? <Field label="Category (rent, labour, transport…)" value={cat} onChangeText={setCat} /> : <>
          <ChipRow>{MODES.map((m) => <Chip key={m} label={m} on={mode === m} onPress={() => setMode(m)} />)}</ChipRow>
          {mode !== 'CASH' && <Field label="Bank name" value={bank} onChangeText={setBank} />}
          {mode === 'CHEQUE' && <><Field label="Cheque no." keyboardType="number-pad" value={chequeNo} onChangeText={setChequeNo} /><DatePicker label="Cheque date" value={chequeDate} onChange={setChequeDate} /></>}
          {(mode === 'UPI' || mode === 'NEFT' || mode === 'BANK') && <Field label="UTR / Reference no." autoCapitalize="characters" value={utr} onChangeText={setUtr} />}
          {!!party && !!amt && <Card style={{ gap: 2 }}><T size="sm" muted>Remaining balance</T><Amount paise={after} bold /></Card>}
        </>}
      </>}
      {kind !== 'EXPENSE' && <Field label="Narration (optional)" value={narr} onChangeText={setNarr} />}
      {msg && <Banner tone={msg.err ? 'error' : 'warn'} text={msg.t} />}
      <Button label={editId ? 'Update' : t('save')} onPress={save} disabled={!repo} loading={saving} />
      {editId && <Button kind="ghost" label="Cancel edit" onPress={reset} />}
    </ScrollView></Screen>
  );
}
