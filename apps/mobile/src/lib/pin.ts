import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as LocalAuth from 'expo-local-authentication';
const salted = (pin: string, salt: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + ':' + pin);
export const hasPin = async () => !!(await SecureStore.getItemAsync('pin_hash'));
export async function setPin(pin: string) {
  if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4-6 digits');
  const salt = Crypto.randomUUID();
  await SecureStore.setItemAsync('pin_salt', salt); await SecureStore.setItemAsync('pin_hash', await salted(pin, salt));
  await resetAttempts();
}
export const removePin = async () => { for (const k of ['pin_hash', 'pin_salt']) await SecureStore.deleteItemAsync(k); await resetAttempts(); };

// ---- brute-force protection: 5 wrong tries lock the keypad for 30 s, doubling each further round (max 15 min). Survives app restarts.
const FAILS = 'pin_fails', UNTIL = 'pin_lock_until';
const resetAttempts = async () => { await SecureStore.deleteItemAsync(FAILS); await SecureStore.deleteItemAsync(UNTIL); };
/** Seconds the keypad is still locked (0 = free to try). */
export async function lockedForSeconds(): Promise<number> {
  const until = Number(await SecureStore.getItemAsync(UNTIL)) || 0;
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}
export async function checkPin(pin: string): Promise<{ ok: boolean; lockedFor: number; left: number }> {
  const wait = await lockedForSeconds(); if (wait > 0) return { ok: false, lockedFor: wait, left: 0 };
  const [h, s] = await Promise.all([SecureStore.getItemAsync('pin_hash'), SecureStore.getItemAsync('pin_salt')]);
  if (!!h && !!s && (await salted(pin, s)) === h) { await resetAttempts(); return { ok: true, lockedFor: 0, left: 5 }; }
  const fails = (Number(await SecureStore.getItemAsync(FAILS)) || 0) + 1;
  await SecureStore.setItemAsync(FAILS, String(fails));
  if (fails % 5 === 0) {
    const secs = Math.min(900, 30 * 2 ** (fails / 5 - 1));
    await SecureStore.setItemAsync(UNTIL, String(Date.now() + secs * 1000));
    return { ok: false, lockedFor: secs, left: 0 };
  }
  return { ok: false, lockedFor: 0, left: 5 - (fails % 5) };
}
export const biometric = async () => (await LocalAuth.hasHardwareAsync()) && (await LocalAuth.isEnrolledAsync())
  ? (await LocalAuth.authenticateAsync({ promptMessage: 'Unlock Mandi Khata' })).success : false;
