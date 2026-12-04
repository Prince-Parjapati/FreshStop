// End-to-end check of the REAL client licence code against a LOCAL Supabase stack (never production).
// Run:  supabase start && supabase functions serve --env-file <file with LICENCE_PRIVATE_KEY> --no-verify-jwt
//       LOCAL_SUPABASE_URL=http://127.0.0.1:54321 LOCAL_SUPABASE_ANON_KEY=... LOCAL_SUPABASE_SERVICE_KEY=... LOCAL_LICENCE_PUBLIC_KEY=<hex> LOCAL_DB_CONTAINER=supabase_db_app npx vitest run licence.integration
// Skipped automatically when LOCAL_SUPABASE_URL is not set (normal `npm test` / CI).
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

const E = process.env; const ON = !!E.LOCAL_SUPABASE_URL;
const store = new Map<string, string>();
let androidId = 'android-A';
vi.mock('expo-secure-store', () => ({ getItemAsync: async (k: string) => store.get(k) ?? null, setItemAsync: async (k: string, v: string) => { store.set(k, v); }, deleteItemAsync: async (k: string) => { store.delete(k); } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => randomUUID(), CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: async (_a: string, s: string) => createHash('sha256').update(s).digest('hex') }));
vi.mock('expo-application', () => ({ getAndroidId: () => androidId, nativeApplicationVersion: '1.0.0' }));
vi.mock('react-native', () => ({ Platform: { OS: 'android', Version: 34 }, AppState: { addEventListener: () => ({ remove() {} }) } }));
const mk = (key = E.LOCAL_SUPABASE_ANON_KEY!) => createClient(E.LOCAL_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
const client = ON ? mk() : (null as never);
vi.mock('./supabase', () => ({ get supabase() { return client; } }));
const sql = (q: string) => execFileSync('docker', ['exec', E.LOCAL_DB_CONTAINER ?? 'supabase_db_app', 'psql', '-U', 'postgres', '-At', '-c', q]).toString().trim();

describe.skipIf(!ON)('licence flow (real client code, local server)', () => {
  it('signup -> trial -> trial over -> pay -> approve -> unlocked -> routed to the app; device reset', async () => {
    process.env.EXPO_PUBLIC_LICENCE_PUBLIC_KEY = E.LOCAL_LICENCE_PUBLIC_KEY;
    const { checkLicence, hasClaims } = await import('./licence');
    const { routeFor } = await import('./route');
    const tag = String(Date.now()).slice(-8);

    const su = await client.auth.signUp({ email: `it${tag}@t.io`, password: 'a12345678', options: { data: { full_name: 'T', shop_name: 'S', phone: `9${tag}0`.slice(0, 10), city: 'P' } } });
    expect(su.error).toBeNull(); const uid = su.data.user!.id;

    let g = await checkLicence();                       // new account: free trial
    expect(hasClaims(g) && g.kind).toBe('OK'); expect(hasClaims(g) && g.claims.status).toBe('TRIAL');
    expect(routeFor({ authed: true, gate: g, top: 'auth' })).toBe('/(tabs)');

    sql(`update profiles set trial_ends_at = now() - interval '1 day' where id = '${uid}'`);
    g = await checkLicence();                           // trial over: must show the payment page
    expect(g.kind).toBe('NO_LICENCE');
    expect(routeFor({ authed: true, gate: g, top: '(tabs)' })).toBe('/pay');

    const q = await client.rpc('quote_price', { p_code: null });
    const ins = await client.from('payment_requests').insert({ user_id: uid, plan_id: q.data.plan_id, amount_paise: q.data.amount_paise, utr: `UTR${tag}XY`, payer_name: 'T', method: 'UPI' });
    expect(ins.error).toBeNull();
    g = await checkLicence(); expect(g.kind).toBe('NO_LICENCE');   // still waiting: stays on /pay
    expect(routeFor({ authed: true, gate: g, top: 'pay' })).toBeNull();

    const admin = mk(); const a = await admin.auth.signUp({ email: `adm${tag}@t.io`, password: 'a12345678', options: { data: { phone: `8${tag}0`.slice(0, 10) } } });
    sql(`update profiles set role = 'admin', status = 'ACTIVE' where id = '${a.data.user!.id}'`);
    const pid = sql(`select id from payment_requests where user_id = '${uid}'`);
    expect((await admin.rpc('approve_payment', { p_id: pid })).error).toBeNull();

    g = await checkLicence();                           // the moment the pay screen re-checks after approval
    expect(hasClaims(g) && g.kind).toBe('OK'); expect(hasClaims(g) && g.claims.status).toBe('ACTIVE');
    expect(routeFor({ authed: true, gate: g, top: 'pay' })).toBe('/(tabs)');

    // "Reset device": admin frees the account; the same phone registers again, a different phone can take over.
    expect((await admin.rpc('admin_reset_devices', { p_user: uid })).error).toBeNull();
    expect(sql(`select count(*) from devices where user_id = '${uid}' and is_active`)).toBe('0');
    androidId = 'android-B'; store.delete('device_uuid');   // a new phone (or reinstall)
    g = await checkLicence(); expect(hasClaims(g) && g.kind).toBe('OK');
    androidId = 'android-C'; store.delete('device_uuid');   // a third phone while B is active -> refused
    g = await checkLicence(); expect(g.kind).toBe('DEVICE_LIMIT');
    expect(routeFor({ authed: true, gate: g, top: '(tabs)' })).toBe('/locked');
  }, 60000);
});
