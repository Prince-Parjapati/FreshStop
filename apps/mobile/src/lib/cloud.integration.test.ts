// End-to-end check of the REAL cloud backup code against a LOCAL Supabase stack (never production): phone A backs up, phone B restores.
// Run: LOCAL_SUPABASE_URL=http://127.0.0.1:54321 LOCAL_SUPABASE_ANON_KEY=... npx vitest run cloud.integration   (skipped otherwise)
import { createClient } from '@supabase/supabase-js';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { migrate } from '../db/migrate';
import { Repo } from '../db/repo';
import type { Db } from '../db/types';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

const E = process.env; const ON = !!E.LOCAL_SUPABASE_URL;
const secure = new Map<string, string>(); const kv = new Map<string, string>();
vi.mock('expo-secure-store', () => ({ getItemAsync: async (k: string) => secure.get(k) ?? null, setItemAsync: async (k: string, v: string) => { secure.set(k, v); }, deleteItemAsync: async (k: string) => { secure.delete(k); } }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (k: string) => kv.get(k) ?? null, setItem: async (k: string, v: string) => { kv.set(k, v); },
  multiSet: async (p: [string, string][]) => p.forEach(([k, v]) => kv.set(k, v)), multiRemove: async (ks: string[]) => ks.forEach((k) => kv.delete(k)) } }));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));
const client = ON ? createClient(E.LOCAL_SUPABASE_URL!, E.LOCAL_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }) : (null as never);
vi.mock('./supabase', () => ({ get supabase() { return client; } }));

async function phone() {
  const d = new DatabaseSync(':memory:'); d.exec('PRAGMA foreign_keys=ON');
  const db: Db = { exec: (s) => d.exec(s), run: (s, p = []) => { d.prepare(s).run(...(p as any[])); }, all: (s, p = []) => d.prepare(s).all(...(p as any[])) as any[],
    tx: async (fn) => { d.exec('BEGIN'); try { const r = await fn(); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; } } };
  await migrate(db); const repo = new Repo(db); await repo.seedSystemAccounts(); return repo;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(!ON)('cloud backup (real client code, local storage)', () => {
  it('phone A backs up automatically-on-change; phone B restores; passphrase, retention and isolation hold', async () => {
    const cloud = await import('./cloud');
    const tag = String(Date.now()).slice(-8);
    const su = await client.auth.signUp({ email: `cb${tag}@t.io`, password: 'a12345678', options: { data: { full_name: 'T', shop_name: 'S', phone: `8${tag}1`.slice(0, 10), city: 'P' } } });
    expect(su.error).toBeNull();

    // phone A: some books
    const A = await phone(); await A.saveCompany({ name: 'Ram Traders' });
    const cust = await A.addAccount({ name: 'Sita Devi', type: 'CUSTOMER' });
    const bill = await A.createSale({ partyId: cust, date: '2026-04-10', lines: [{ itemName: 'Tomato', qty: 10, unit: 'KG', ratePaise: 4000, commissionPct: -10, deliveryPaise: 500 }] });

    expect(await cloud.backupToCloud(A)).toBe('off');                                   // not enabled yet
    await expect(cloud.enableCloud(A, 'short')).rejects.toThrow('at least 8');
    await cloud.enableCloud(A, 'correct horse');
    expect((await cloud.listCloud()).length).toBe(1);
    expect(await cloud.backupToCloud(A)).toBe('unchanged');                             // nothing changed -> no upload, no quota use
    expect((await cloud.listCloud()).length).toBe(1);

    // a change -> new copy; retention keeps only 3
    for (let i = 0; i < 4; i++) { await wait(1100); await A.addAccount({ name: `Cust ${i}`, type: 'CUSTOMER' }); expect(await cloud.backupToCloud(A)).toBe('uploaded'); }
    const copies = await cloud.listCloud(); expect(copies.length).toBe(3);
    expect(copies[0]!.at).toBeGreaterThan(copies[2]!.at);

    // phone B (brand new, empty): wrong passphrase refused, right one restores EVERYTHING
    const B = await phone(); expect((await B.counts()).parties).toBe(0);
    await expect(cloud.restoreFromCloud(B, copies[0]!.name, 'wrong passphrase')).rejects.toThrow('Wrong password or corrupt file');
    await cloud.restoreFromCloud(B, copies[0]!.name, 'correct horse');
    expect((await B.company())?.name).toBe('Ram Traders');
    expect((await B.counts()).parties).toBe((await A.counts()).parties);
    expect((await B.counts()).vouchers).toBe(1);
    expect(await B.fingerprint()).toBe(await A.fingerprint());
    const row = (await (B as any).db.all('SELECT debit_paise d, credit_paise c FROM transaction_lines WHERE txn_id=?', [bill.id]));
    expect(row.length).toBeGreaterThan(0);                                              // the negative-commission bill came across intact
    expect(await B.fingerprint()).toBe(await A.fingerprint());

    // turning on from another phone with the wrong passphrase must be refused (all copies stay under one passphrase)
    await cloud.disableCloud(false);
    const C = await phone();
    await expect(cloud.enableCloud(C, 'a different one')).rejects.toThrow('Wrong password or corrupt file');
    await cloud.enableCloud(C, 'correct horse'); expect((await cloud.listCloud()).length).toBeGreaterThan(0);

    // someone else cannot see these copies
    const other = createClient(E.LOCAL_SUPABASE_URL!, E.LOCAL_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const os = await other.auth.signUp({ email: `cc${tag}@t.io`, password: 'a12345678', options: { data: { full_name: 'O', shop_name: 'S', phone: `7${tag}2`.slice(0, 10), city: 'P' } } });
    const mine = (await client.auth.getSession()).data.session!.user.id;
    expect(os.data.session).not.toBeNull();   // really logged in, so an empty list is RLS, not 'no session'
    const peek = await other.storage.from('backups').list(mine); expect(peek.data ?? []).toHaveLength(0);

    // delete everything
    await cloud.disableCloud(true); expect((await cloud.listCloud()).length).toBe(0);
  }, 90_000);
});
