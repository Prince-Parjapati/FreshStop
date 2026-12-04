// Pure licence-gate types and helpers (no native imports) so routing logic can be unit-tested in plain Node.
import type { LicenceClaims, LicenceState } from '@mandimart/shared';

export type ClaimGate = { kind: LicenceState; claims: LicenceClaims; daysLeft: number };
export type Gate =
  | { kind: 'NO_LICENCE'; serverStatus?: string; trialEnded?: boolean }
  /** The server refused this phone: the subscription is bound to another device. */
  | { kind: 'DEVICE_LIMIT' }
  | ClaimGate;
export const hasClaims = (g: Gate | null | undefined): g is ClaimGate => !!g && g.kind !== 'NO_LICENCE' && g.kind !== 'DEVICE_LIMIT';

/** Trial info derived from the gate (null when the user holds a paid licence). */
export function trialInfo(g: Gate | null): { daysLeft: number; endsAt: number } | null {
  if (!hasClaims(g) || g.claims.status !== 'TRIAL' || g.claims.exp == null) return null;
  return { endsAt: g.claims.exp * 1000, daysLeft: Math.max(0, Math.ceil((g.claims.exp * 1000 - Date.now()) / 86400000)) };
}
