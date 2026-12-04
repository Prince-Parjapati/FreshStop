import { gcm } from '@noble/ciphers/aes';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { getRandomBytes } from 'expo-crypto';
import { gunzipSync, gzipSync } from 'fflate';

// Salt / IV must come from the OS: Hermes has no globalThis.crypto, so @noble/hashes' own randomBytes throws "crypto.getRandomValues must be defined" on the phone.
const randomBytes = (n: number): Uint8Array => getRandomBytes(n);

const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
// 100k PBKDF2 rounds take a second or two on a phone, so the last derived key is remembered (same passphrase + salt = same key).
let memo: { id: string; k: Uint8Array } | null = null;
const key = (pw: string, salt: Uint8Array) => {
  const id = pw + '|' + b64(salt);
  if (memo?.id === id) return memo.k;
  const k = pbkdf2(sha256, new TextEncoder().encode(pw), salt, { c: 100_000, dkLen: 32 });
  memo = { id, k }; return k;
};

export interface EncryptOpts {
  /** Gzip before encrypting (mk:2). Used for cloud copies to stay far below the free storage quota. File backups stay mk:1 so older app builds can still read them. */
  compress?: boolean;
  /** Reuse a salt (one per account) so the derived key can be cached between automatic backups. The IV is always fresh. */
  salt?: Uint8Array;
}
/** AES-256-GCM, PBKDF2 key from the user's passphrase. Output is a JSON envelope string. */
export function encryptBackup(obj: unknown, password: string, opts: EncryptOpts = {}): string {
  const salt = opts.salt ?? randomBytes(16), iv = randomBytes(12);
  let bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (opts.compress) bytes = gzipSync(bytes, { level: 6 });
  const ct = gcm(key(password, salt), iv).encrypt(bytes);
  return JSON.stringify({ mk: opts.compress ? 2 : 1, s: b64(salt), i: b64(iv), d: b64(ct) });
}
export function decryptBackup(text: string, password: string): any {
  let e: any; try { e = JSON.parse(text); } catch { throw new Error('Not a Mandi Khata backup'); }
  if (e?.mk !== 1 && e?.mk !== 2) throw new Error('Not a Mandi Khata backup');
  let plain: Uint8Array;
  try { plain = gcm(key(password, unb64(e.s)), unb64(e.i)).decrypt(unb64(e.d)); } catch { throw new Error('Wrong password or corrupt file'); }
  try { return JSON.parse(new TextDecoder().decode(e.mk === 2 ? gunzipSync(plain) : plain)); } catch { throw new Error('Wrong password or corrupt file'); }
}
/** The salt of an envelope, so a new phone can reuse it for later backups. */
export const envelopeSalt = (text: string): Uint8Array | null => { try { return unb64(JSON.parse(text).s); } catch { return null; } };
export const generateSalt = () => randomBytes(16);
export const saltToText = b64; export const saltFromText = unb64;
