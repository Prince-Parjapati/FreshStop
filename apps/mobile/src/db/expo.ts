import * as SQLite from 'expo-sqlite';
import type { Db } from './types';
import { migrate } from './migrate';
import { Repo } from './repo';

let repo: Repo | null = null;
let inflight = 0;
/** expo-sqlite wraps the real SQLite error as "Call to function 'NativeStatement.finalizeAsync' has been rejected. → Caused by: <real error>". Show only the real one. */
export const unwrapDbError = (e: unknown): Error => {
  const m = String((e as any)?.message ?? e); const i = m.lastIndexOf('Caused by:');
  const real = i >= 0 ? m.slice(i + 10).replace(/^\s*(Error code[^:]*:\s*)?/, '').trim() : '';
  return real ? Object.assign(new Error(real), { cause: e }) : (e as Error);
};
const track = async <T>(op: () => Promise<T>): Promise<T> => { inflight++; try { return await op(); } catch (e) { throw unwrapDbError(e); } finally { inflight--; } };
/** Resolves once no database call is running (or after maxMs). Call before anything that tears the JS runtime down (OTA reload). */
export async function quiesceDb(maxMs = 4000) {
  const t = Date.now();
  while (inflight > 0 && Date.now() - t < maxMs) await new Promise((r) => setTimeout(r, 50));
}
export async function getRepo(deviceId = 'local'): Promise<Repo> {
  if (repo) return repo;
  const raw = await SQLite.openDatabaseAsync('mandimart.db');
  await raw.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  // ONE connection for everything. The previous design swapped in a second "exclusive transaction" connection for the duration of a
  // transaction; any query from another screen that overlapped it ran on that connection and could finish after it was released, and
  // writes from the two connections could hit SQLITE_BUSY. expo-sqlite reports both as "Call to function 'NativeStatement.finalizeAsync'
  // has been rejected", masking the real error. A single connection serialises statements natively.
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
  await migrate(db);
  repo = new Repo(db, deviceId);
  await repo.seedSystemAccounts();
  return repo;
}
