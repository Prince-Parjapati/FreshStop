import { randomBytes as nodeRandomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Hermes (the JS engine on the phone) has no globalThis.crypto, so backups must take their salt / IV from expo-crypto.
// Node (where these tests run) does have it, which is why this regression went unnoticed: assert on the source, not just the round trip.
const getRandomBytes = vi.hoisted(() => vi.fn());
vi.mock('expo-crypto', () => ({ getRandomBytes }));

import { decryptBackup, encryptBackup, generateSalt } from './backup';

describe('backup randomness (works without globalThis.crypto)', () => {
  beforeEach(() => { getRandomBytes.mockReset(); getRandomBytes.mockImplementation((n: number) => new Uint8Array(nodeRandomBytes(n))); });

  it('draws salt and IV from expo-crypto and still round-trips', () => {
    const env = encryptBackup({ hello: 'mandi' }, 'pass1234');
    expect(getRandomBytes.mock.calls.map((c) => c[0])).toEqual([16, 12]); // salt, then IV
    expect(decryptBackup(env, 'pass1234')).toEqual({ hello: 'mandi' });
  });

  it('reuses a supplied salt and only draws a fresh IV', () => {
    encryptBackup({ a: 1 }, 'pass1234', { salt: new Uint8Array(16) });
    expect(getRandomBytes.mock.calls.map((c) => c[0])).toEqual([12]);
  });

  it('generateSalt returns 16 bytes from expo-crypto', () => {
    expect(generateSalt()).toHaveLength(16);
    expect(getRandomBytes).toHaveBeenCalledWith(16);
  });

  it('uses a fresh IV every time', () => {
    const a = JSON.parse(encryptBackup({ x: 1 }, 'pass1234', { salt: new Uint8Array(16) })).i;
    const b = JSON.parse(encryptBackup({ x: 1 }, 'pass1234', { salt: new Uint8Array(16) })).i;
    expect(a).not.toEqual(b);
  });
});
