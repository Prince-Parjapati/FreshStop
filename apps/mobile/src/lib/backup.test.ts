import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
// expo-crypto is native; in Node stand in for it with node:crypto (backup.random.test.ts checks the wiring itself).
vi.mock('expo-crypto', () => ({ getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) }));
import { decryptBackup, encryptBackup, envelopeSalt, generateSalt } from './backup';

const dump = { app: 'mandi-khata', version: 1, data: { accounts: Array.from({ length: 800 }, (_, i) => ({ id: 'a' + i, name: 'Customer ' + i, phone: '98765' + String(i).padStart(5, '0') })), transactions: [] } };
describe('backup envelope', () => {
  it('round-trips (plain, mk:1) and a wrong password is rejected', () => {
    const t = encryptBackup(dump, 'secret-pass'); expect(JSON.parse(t).mk).toBe(1);
    expect(decryptBackup(t, 'secret-pass')).toEqual(dump);
    expect(() => decryptBackup(t, 'wrong-pass')).toThrow('Wrong password or corrupt file');
  });
  it('round-trips compressed (mk:2) and is much smaller', () => {
    const plain = encryptBackup(dump, 'secret-pass'); const z = encryptBackup(dump, 'secret-pass', { compress: true });
    expect(JSON.parse(z).mk).toBe(2); expect(decryptBackup(z, 'secret-pass')).toEqual(dump);
    expect(z.length).toBeLessThan(plain.length * 0.4);
    expect(() => decryptBackup(z, 'nope-nope')).toThrow('Wrong password or corrupt file');
  });
  it('a fixed salt gives a recoverable salt but a new IV every time (no nonce reuse)', () => {
    const salt = generateSalt(); const a = encryptBackup(dump, 'pw-123456', { compress: true, salt }); const b = encryptBackup(dump, 'pw-123456', { compress: true, salt });
    expect(JSON.parse(a).i).not.toBe(JSON.parse(b).i); expect(JSON.parse(a).d).not.toBe(JSON.parse(b).d);
    expect(Array.from(envelopeSalt(a)!)).toEqual(Array.from(salt)); expect(decryptBackup(b, 'pw-123456')).toEqual(dump);
  });
  it('tampered data and non-backups are rejected with readable errors', () => {
    const t = JSON.parse(encryptBackup(dump, 'pw-123456', { compress: true })); t.d = t.d.slice(0, -8) + 'AAAAAAAA';
    expect(() => decryptBackup(JSON.stringify(t), 'pw-123456')).toThrow('Wrong password or corrupt file');
    expect(() => decryptBackup('hello', 'x')).toThrow('Not a Mandi Khata backup');
    expect(() => decryptBackup('{"mk":9}', 'x')).toThrow('Not a Mandi Khata backup');
  });
});
