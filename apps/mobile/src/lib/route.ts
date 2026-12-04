import { hasClaims, trialInfo, type Gate } from './gate';

export interface RouteInput { authed: boolean; gate: Gate | null; top: string | undefined; now?: number }
/**
 * Where the router must send the user, or null to leave them where they are. Pure, so every state is unit-tested (route.test.ts).
 *  - signed out            -> /auth
 *  - on /reset             -> stay, signed in or not (the email link signs the user in, then they choose a new password)
 *  - licence unknown yet   -> stay
 *  - licence OK / WARN     -> /(tabs) when on auth/locked, or on /pay unless trial or renewal is near
 *  - NO_LICENCE / EXPIRED  -> /pay
 *  - anything else (blocked, offline lock, clock tamper, device limit) -> /locked
 * Backup stays reachable while locked so users can always save their own data.
 */
export function routeFor({ authed, gate, top, now = Date.now() }: RouteInput): string | null {
  if (top === 'reset') return null;
  if (!authed) return top !== 'auth' ? '/auth' : null;
  if (!gate) return null;
  const live = hasClaims(gate) && (gate.kind === 'OK' || gate.kind === 'WARN');
  if (top === 'backup' && !live) return null;
  if (live) {
    const trial = !!trialInfo(gate);
    const renewSoon = gate.claims.exp != null && gate.claims.exp * 1000 - now < 30 * 86400000;
    return top === 'auth' || top === 'locked' || (top === 'pay' && !trial && !renewSoon) ? '/(tabs)' : null;
  }
  if (gate.kind === 'NO_LICENCE' || gate.kind === 'EXPIRED') return top !== 'pay' ? '/pay' : null;
  return top !== 'locked' ? '/locked' : null;
}
