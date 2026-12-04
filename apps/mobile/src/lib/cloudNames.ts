// Pure helpers for cloud backup file names and retention (unit-tested; no native imports).
export const KEEP_COPIES = 3;
export const MAX_COPIES_SERVER = 6;   // enforced by the database policy (0007); the app keeps 3
/** "<user id>/2026-12-04T10-30-00Z.mkbackup" — sortable by name, one new file per backup, never overwritten. */
export const backupName = (uid: string, at: number) => `${uid}/${new Date(at).toISOString().slice(0, 19).replace(/:/g, '-')}Z.mkbackup`;
export const parseBackupTime = (name: string): number | null => {
  const m = /(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z\.mkbackup$/.exec(name);
  const t = m ? Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`) : NaN;
  return Number.isFinite(t) ? t : null;
};
/** Names to delete so that only the newest `keep` remain. Anything that is not a backup file is left alone. */
export const toDelete = (names: string[], keep = KEEP_COPIES): string[] =>
  names.filter((n) => parseBackupTime(n) !== null).sort((a, b) => (parseBackupTime(b)! - parseBackupTime(a)!)).slice(keep);
/** Room for one more upload under the server's file cap: delete first when already at the cap. */
export const mustPruneBeforeUpload = (count: number) => count >= MAX_COPIES_SERVER;
