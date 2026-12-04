import { describe, expect, it } from 'vitest';
import { backupName, mustPruneBeforeUpload, parseBackupTime, toDelete } from './cloudNames';

const uid = '0f8fad5b-d9cb-469f-a165-70867728950e';
describe('cloud backup names', () => {
  it('round-trips a timestamp (to the second) and is sortable', () => {
    const t = Date.UTC(2026, 11, 4, 10, 30, 7, 999); const n = backupName(uid, t);
    expect(n).toBe(`${uid}/2026-12-04T10-30-07Z.mkbackup`); expect(parseBackupTime(n)).toBe(Date.UTC(2026, 11, 4, 10, 30, 7));
    expect(backupName(uid, t + 60000) > n).toBe(true);
  });
  it('rejects names that are not backups', () => { for (const n of ['x', `${uid}/notes.txt`, `${uid}/2026-13-45T99-99-99Z.mkbackup`]) expect(parseBackupTime(n)).toBeNull(); });
});
describe('retention', () => {
  const at = (m: number) => backupName(uid, Date.UTC(2026, 11, 4, 10, m, 0));
  it('keeps the newest 3 and deletes the rest, regardless of listing order', () => {
    const names = [at(5), at(40), at(1), at(30), at(20)];
    expect(toDelete(names).sort()).toEqual([at(1), at(5)].sort());
  });
  it('deletes nothing when there are 3 or fewer, and never touches foreign files', () => {
    expect(toDelete([at(1), at(2), at(3)])).toEqual([]);
    expect(toDelete([`${uid}/readme.txt`, at(1)])).toEqual([]);
  });
  it('knows when the server cap (6 files) is reached', () => { expect(mustPruneBeforeUpload(5)).toBe(false); expect(mustPruneBeforeUpload(6)).toBe(true); });
});
