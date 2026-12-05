import { describe, it, expect } from 'vitest';
import { dbFileFor, LEGACY_DB } from './dbName';
describe('one database file per account', () => {
  const a = '11111111-aaaa-bbbb-cccc-000000000001', b = '22222222-aaaa-bbbb-cccc-000000000002';
  it('the account that adopted the old single database keeps it; everyone else gets their own file', () => {
    expect(dbFileFor(a, a)).toBe(LEGACY_DB);
    expect(dbFileFor(b, a)).toBe(`mandimart-${b}.db`);
    expect(dbFileFor(b, a)).not.toBe(dbFileFor(a, a));
  });
  it('different accounts never share a file, and the name is filename-safe', () => {
    expect(new Set([a, b, 'c'].map((u) => dbFileFor(u, 'someone-else'))).size).toBe(3);
    expect(dbFileFor('../../etc/passwd', null)).toBe('mandimart-______etc_passwd.db');
  });
});
