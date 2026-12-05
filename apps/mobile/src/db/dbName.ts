// Pure helper (no native imports) so the per-account database naming can be unit-tested in plain Node.
export const LEGACY_DB = 'mandimart.db';
export const LEGACY_OWNER_KEY = 'legacy_db_owner';
/**
 * The database file for an account. `legacyOwner` is the one account that adopted the pre-upgrade single database;
 * everybody else gets "mandimart-<uid>.db". The uid is reduced to safe filename characters.
 */
export const dbFileFor = (uid: string, legacyOwner: string | null): string =>
  uid === legacyOwner ? LEGACY_DB : `mandimart-${uid.replace(/[^\w-]/g, '_')}.db`;

/** expo-sqlite wraps the real SQLite error as "Call to function 'NativeStatement.finalizeAsync' has been rejected. → Caused by: <real error>". Show only the real one. */
export const unwrapDbError = (e: unknown): Error => {
  const m = String((e as any)?.message ?? e); const i = m.lastIndexOf('Caused by:');
  const real = i >= 0 ? m.slice(i + 10).replace(/^\s*(Error code[^:]*:\s*)?/, '').trim() : '';
  return real ? Object.assign(new Error(real), { cause: e }) : (e as Error);
};
