export interface LicenceClaims {
  uid: string; plan: string; iat: number; exp: number | null; dev: string;
  graceDays: number; status: 'ACTIVE' | 'TRIAL' | 'BLOCKED' | 'EXPIRED';
}
export type LicenceState = 'OK' | 'WARN' | 'LOCKED_OFFLINE' | 'BLOCKED' | 'EXPIRED' | 'CLOCK_TAMPER';
const DAY = 86400000;
/**
 * Decide app lock state from verified claims + last successful online verification.
 * - `lastSeenMonotonic` is the latest time ever observed (device clock or server time): a clock set back by more than a day is rejected.
 * - `iat` is the SERVER time the token was minted at, so a device clock behind it is also a clock rollback.
 */
export function licenceState(c: LicenceClaims, now: number, lastVerifiedAt: number, lastSeenMonotonic: number): LicenceState {
  if (now < lastSeenMonotonic - DAY) return 'CLOCK_TAMPER';
  if (c.iat && now < c.iat * 1000 - DAY) return 'CLOCK_TAMPER';
  if (c.status === 'BLOCKED') return 'BLOCKED';
  if (c.status === 'EXPIRED' || (c.exp !== null && now > c.exp * 1000)) return 'EXPIRED';
  const age = (now - lastVerifiedAt) / DAY;
  if (age > c.graceDays) return 'LOCKED_OFFLINE';
  if (age > c.graceDays - 4) return 'WARN';
  return 'OK';
}
