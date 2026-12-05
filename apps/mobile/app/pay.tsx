import { useCallback, useEffect, useRef, useState } from 'react';
import { KScroll as ScrollView } from '../src/ui/kit';
import { Linking, View } from 'react-native';
import { openWhatsApp } from '../src/lib/share';
import { formatINR, paymentSubmitSchema } from '@mandimart/shared';
import { supabase } from '../src/lib/supabase';
import { useRouter } from 'expo-router';
import { checkLicence, hasClaims, trialInfo } from '../src/lib/licence';
import { useApp } from '../src/lib/store';
import { Banner, Button, Card, Field, Screen, T } from '../src/ui/kit';

export default function Pay() {
  const setGate = useApp((s) => s.setGate); const gate = useApp((s) => s.gate); const router = useRouter(); const trial = trialInfo(gate);
  const claims = hasClaims(gate) ? gate.claims : null;
  const live = hasClaims(gate) && (gate.kind === 'OK' || gate.kind === 'WARN');
  const lapsed = hasClaims(gate) && gate.kind === 'EXPIRED' && claims?.status !== 'TRIAL';
  const ended = !trial && !live;
  const paid = live && claims?.status === 'ACTIVE';
  const expMs: number | null = paid && claims?.exp ? claims.exp * 1000 : null;
  const daysToExpiry = expMs ? Math.ceil((expMs - Date.now()) / 86400000) : null;
  const lastSeen = useRef<string | undefined>(undefined); const liveRef = useRef(live); liveRef.current = live;
  const [st, setSt] = useState<{ profile?: any; plan?: any; settings: Record<string, any>; last?: any }>({ settings: {} });
  const [code, setCode] = useState(''); const [quote, setQuote] = useState<{ amount: number; note?: string } | null>(null);
  const [utr, setUtr] = useState(''); const [payer, setPayer] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser(); if (!u.user) return;
    const [p, pl, s, last] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', u.user!.id).single(),
      supabase.from('plans').select('*').eq('is_active', true).limit(1).maybeSingle(),
      supabase.from('public_settings').select('*'),
      supabase.from('payment_requests').select('*').eq('user_id', u.user!.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    setSt({ profile: p.data, plan: pl.data, settings: Object.fromEntries((s.data ?? []).map((r: any) => [r.key, r.value])), last: last.data });
    // Re-check the licence when the admin approves (SUBMITTED -> APPROVED), or whenever the server says we are paid/approved
    // but this phone is not unlocked yet. (Previously a single failed re-check was never retried, leaving the user on this page.)
    const st = last.data?.status as string | undefined;
    const approvedNow = st === 'APPROVED' && lastSeen.current !== 'APPROVED';
    const paidButLocked = (st === 'APPROVED' || p.data?.status === 'ACTIVE') && !liveRef.current;
    lastSeen.current = st;
    if (approvedNow || paidButLocked) setGate(await checkLicence());
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);

  const { profile, plan, settings, last } = st;
  const amount = quote?.amount ?? plan?.price_paise ?? 0;
  const upi = `upi://pay?pa=${encodeURIComponent(settings.upi_id ?? '')}&pn=${encodeURIComponent(settings.upi_name ?? 'Mandi Khata')}&am=${(amount / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(profile?.user_code ?? '')}`;
  const applyCode = async () => {
    const { data } = await supabase.rpc('quote_price', { p_code: code || null });
    if (data?.ok) setQuote({ amount: data.amount_paise, note: code ? 'Discount applied' : undefined });
    else { setQuote(null); setErr(data?.reason === 'INVALID_CODE' ? 'Invalid or expired code' : 'Could not apply code'); }
  };
  const waiting = last?.status === 'SUBMITTED';

  const submit = async () => {
    setErr('');
    const r = paymentSubmitSchema.safeParse({ utr, payerName: payer, method: 'UPI', amountPaise: amount });
    if (!r.success) return setErr(r.error.issues[0]!.message);
    setBusy(true);
    const { error } = await supabase.from('payment_requests').insert({ user_id: profile.id, plan_id: plan.id, amount_paise: amount, discount_code: quote?.note ? code.trim().toUpperCase() : null, utr: r.data.utr.toUpperCase(), payer_name: r.data.payerName, method: 'UPI' });
    setBusy(false);
    if (error) setErr(error.code === '23505' ? 'This UTR is already used.' : error.message.includes('mismatch') ? 'Price changed — tap Apply code again.' : error.message); else load();
  };
  return (
    <Screen top><ScrollView contentContainerStyle={{ gap: 12, paddingTop: 40 }}>
      <T size="xl" bold>{trial ? 'Subscribe to Mandi Khata' : lapsed || paid ? 'Renew your subscription' : 'Activate Mandi Khata'}</T>
      {trial && <Banner text={`Free trial: ${trial.daysLeft} day${trial.daysLeft === 1 ? '' : 's'} left. Subscribe now (${formatINR(amount, { decimals: false })} per year) and keep all your data and entries.`} />}
      {ended && <Banner tone="error" text={lapsed ? 'Your yearly subscription has expired. Renew to unlock the app — your data on this phone is safe and will be there when you unlock.' : 'Your free trial has ended. Subscribe to unlock the app — your data on this phone is safe and will be there when you unlock.'} />}
      {paid && daysToExpiry !== null && <Banner text={`Your subscription ends in ${daysToExpiry} day${daysToExpiry === 1 ? '' : 's'}. Renewing now adds 12 months after your current end date — no days are lost.`} />}
      <Card>
        <T muted>Yearly subscription · 12 months</T><T size="xxl" bold>{formatINR(amount, { decimals: false })} <T muted>/ year</T></T>
        <T muted>Your code: {profile?.user_code}</T>
      </Card>
      {last?.status === 'REJECTED' && <Banner tone="error" text={`Payment rejected: ${last.admin_note ?? ''}. Please resubmit.`} />}
      {waiting ? (
        <Card><T bold>Waiting for approval…</T><T muted>UTR {last.utr}. This page updates automatically.</T><Button kind="ghost" label="Check status now" onPress={async () => { setGate(await checkLicence()); load(); }} /></Card>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}><View style={{ flex: 1 }}><Field label="Discount code (optional)" autoCapitalize="characters" value={code} onChangeText={setCode} /></View><Button kind="ghost" label="Apply" onPress={applyCode} /></View>
          {!!quote?.note && <Banner text={`${quote.note}: pay ${formatINR(amount, { decimals: false })}`} />}
          <Button label={`Pay ${formatINR(amount, { decimals: false })} via UPI`} onPress={() => Linking.openURL(upi)} disabled={!settings.upi_id} />
          <T muted>UPI ID: {settings.upi_id || '—'}</T>
          <Field label="UTR / Transaction ID" autoCapitalize="characters" value={utr} onChangeText={setUtr} />
          <Field label="Payer name" value={payer} onChangeText={setPayer} />
          {!!err && <Banner tone="error" text={err} />}
          <Button label="I have paid — submit" onPress={submit} loading={busy} />
        </>
      )}
      {!!settings.whatsapp && <Button kind="ghost" label="Contact admin on WhatsApp" onPress={() => openWhatsApp(String(settings.whatsapp), `Hello, I need help with my Mandi Khata subscription${profile?.user_code ? ' (code ' + profile.user_code + ')' : ''}.`)} />}
      {(trial || live) && <Button kind="ghost" label="Back to app" onPress={() => router.replace('/(tabs)')} />}
      <View><Button kind="ghost" label="Logout" onPress={() => supabase.auth.signOut()} /></View>
    </ScrollView></Screen>
  );
}
