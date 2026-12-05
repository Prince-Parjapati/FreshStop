import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import type { Db } from './types';
import { migrate } from './migrate';
import { Repo } from './repo';
import { dbFileFor, LEGACY_OWNER_KEY, unwrapDbError } from './dbName';
export { unwrapDbError };
import { supabase } from '../lib/supabase';

/**
 * ONE database file PER ACCOUNT. Every login gets its own books (items, rates, parties, entries), so two people using the same phone
 * can never see or overwrite each other's data. The previous design used a single "mandimart.db" for everybody, which leaked the
 * first user's items and prices to the next account that signed in (and that account's cloud backup then uploaded them).
 */
let current: { uid: string; repo: Repo; raw: SQLite.SQLiteDatabase } | null = null;
let opening: { uid: string; p: Promise<Repo> } | null = null;
let inflight = 0;
const listeners = new Set<() => void>();
/** Called whenever the active account's repo is closed/replaced, so screens holding the old one reload. */
export const onRepoReset = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

const track = async <T>(op: () => Promise<T>): Promise<T> => { inflight++; try { return await op(); } catch (e) { throw unwrapDbError(e); } finally { inflight--; } };
/** Resolves once no database call is running (or after maxMs). Call before anything that tears the JS runtime down (OTA reload). */
export async function quiesceDb(maxMs = 4000) {
  const t = Date.now();
  while (inflight > 0 && Date.now() - t < maxMs) await new Promise((r) => setTimeout(r, 50));
}

const signedInUid = async (): Promise<string | null> => (await supabase.auth.getSession()).data.session?.user.id ?? null;

/**
 * Which file belongs to this account. The first account to sign in after upgrading from the single-database version adopts the
 * existing file (so nobody loses their books); every other account starts with its own empty file.
 */
async function fileFor(uid: string): Promise<string> {
  let owner = await SecureStore.getItemAsync(LEGACY_OWNER_KEY);
  if (!owner) { await SecureStore.setItemAsync(LEGACY_OWNER_KEY, uid); owner = uid; }
  return dbFileFor(uid, owner);
}

async function open(uid: string, deviceId: string): Promise<Repo> {
  const raw = await SQLite.openDatabaseAsync(await fileFor(uid));
  await raw.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  // ONE connection per account. A second "exclusive transaction" connection let queries from another screen run on a connection that
  // was already released, and writes from two connections could hit SQLITE_BUSY (reported as "NativeStatement.finalizeAsync has been
  // rejected", masking the real error). A single connection serialises statements natively.
  const db: Db = {
    exec: (q) => track(() => raw.execAsync(q)),
    run: (q, p = []) => track(async () => { await raw.runAsync(q, p as any[]); }),
    all: (q, p = []) => track(() => raw.getAllAsync(q, p as any[]) as Promise<any[]>),
    tx: async (fn) => {
      let r!: any;
      await track(() => raw.withTransactionAsync(async () => { r = await fn(); }));
      return r;
    },
  };
  try {
    await migrate(db);
    const repo = new Repo(db, deviceId);
    await repo.seedSystemAccounts();
    current = { uid, repo, raw };
    return repo;
  } catch (e) { await raw.closeAsync().catch(() => {}); throw e; }
}

/** The signed-in account's repo. Throws when nobody is signed in: there is deliberately no shared fallback database. */
export async function getRepo(deviceId = 'local'): Promise<Repo> {
  const uid = await signedInUid();
  if (!uid) throw new Error('Please log in first.');
  if (current && current.uid === uid) return current.repo;
  if (opening && opening.uid === uid) return opening.p;   // concurrent callers share ONE open (previously each opened its own connection)
  if (current && current.uid !== uid) await closeRepo();
  const p = open(uid, deviceId).finally(() => { if (opening?.p === p) opening = null; });
  opening = { uid, p };
  return p;
}

/** Close the active account's database (sign-out / account switch) and tell screens to drop the old repo. */
export async function closeRepo() {
  const c = current; current = null; opening = null;
  if (c) { await quiesceDb(1500); await c.raw.closeAsync().catch(() => {}); }
  listeners.forEach((fn) => { try { fn(); } catch { /* a screen unmounted mid-notification */ } });
}

/** Call on every auth change: drops the open database if the signed-in account is different (or nobody is), else just wakes screens waiting for a session. */
export async function syncRepoToSession() {
  const uid = await signedInUid();
  if (current && current.uid !== uid) return closeRepo();
  if (!current) listeners.forEach((fn) => { try { fn(); } catch { /* unmounted */ } });
}
