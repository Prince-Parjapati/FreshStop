import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha512';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as Application from 'expo-application';
import { AppState, Platform } from 'react-native';
import { licenceState, type LicenceClaims, type LicenceState } from '@mandimart/shared';
import { supabase } from './supabase';

ed.etc.sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m));
const PUB = process.env.EXPO_PUBLIC_LICENCE_PUBLIC_KEY ?? '';
const K = { token: 'lic_token', verified: 'lic_verified_at', seen: 'lic_last_seen', dev: 'device_uuid' };

const unb64 = (s: string) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };

export async function deviceHash(): Promise<string> {
  let id = await SecureStore.getItemAsync(K.dev);
  if (!id) { id = Crypto.randomUUID(); await SecureStore.setItemAsync(K.dev, id); }
  const android = Platform.OS === 'android' ? Application.getAndroidId() : '';
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, id + '|' + android);
}

/** Verify the Ed25519 signature locally; returns the claims or null. */
export function verifyToken(token: string, pubHex = PUB): LicenceClaims | null {
  try {
    const [p, s] = token.split('.');
    if (!p || !s || !pubHex) return null;
    const ok = ed.verify(unb64(s), new TextEncoder().encode(p), Uint8Array.from(pubHex.match(/../g)!.map((h) => parseInt(h, 16))));
    return ok ? (JSON.parse(new TextDecoder().decode(unb64(p))) as LicenceClaims) : null;
  } catch { return null; }
}

export type ClaimGate = { kind: LicenceState; claims: LicenceClaims; daysLeft: number };
export type Gate =
  | { kind: 'NO_LICENCE'; serverStatus?: string; trialEnded?: boolean }
  /** The server refused this phone: the subscription is bound to another device. */
  | { kind: 'DEVICE_LIMIT' }
  | ClaimGate;
export const hasClaims = (g: Gate | null | undefined): g is ClaimGate => !!g && g.kind !== 'NO_LICENCE' && g.kind !== 'DEVICE_LIMIT';

async function uidNow(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

let inflight: Promise<Gate> | null = null;
/**
 * Refresh from the server when online, otherwise evaluate the cached signed token.
 * A cached token is only honoured for the SAME account (uid) on the SAME phone (device hash),
 * so signing out and into another account never inherits a paid licence.
 */
export function checkLicence(): Promise<Gate> {
  if (!inflight) inflight = run().finally(() => { inflight = null; });
  return inflight;
}
async function run(): Promise<Gate> {
  const uid = await uidNow();
  if (!uid) return { kind: 'NO_LICENCE' };
  const dev = await deviceHash();
  const now = Date.now();
  let seen = Number(await SecureStore.getItemAsync(K.seen)) || 0;
  try {
    const reg = await supabase.rpc('register_device', { p_hash: dev, p_model: Platform.OS, p_os: String(Platform.Version), p_version: Application.nativeApplicationVersion ?? '1.0.0' });
    if (!reg.error && reg.data && (reg.data as any).ok === false) { await clearLicence(); return { kind: 'DEVICE_LIMIT' }; }
    const { data, error } = await supabase.functions.invoke('get-licence', { body: { deviceHash: dev } });
    if (!error && data) {
      const claims = typeof data.token === 'string' ? verifyToken(data.token) : null;
      if (claims && claims.uid === uid && claims.dev === dev) {
        const serverMs = typeof data.server_time === 'number' ? data.server_time * 1000 : claims.iat * 1000;
        seen = Math.max(seen, now, serverMs);
        await SecureStore.setItemAsync(K.token, data.token);
        await SecureStore.setItemAsync(K.verified, String(now));
        await SecureStore.setItemAsync(K.seen, String(seen));
      } else if (data.reason === 'DEVICE_LIMIT') {
        await clearLicence();
        return { kind: 'DEVICE_LIMIT' };
      } else if (!data.token) {
        // The server answered and says this account has no right to run here (pending, trial over, device not active…).
        await clearLicence();
        return { kind: 'NO_LICENCE', serverStatus: data.status, trialEnded: !!data.trial_ended };
      }
    }
  } catch { /* offline: fall back to the cached token below */ }
  const token = await SecureStore.getItemAsync(K.token);
  const claims = token ? verifyToken(token) : null;
  if (!claims || claims.dev !== dev || claims.uid !== uid) { if (claims && claims.uid !== uid) await clearLicence(); return { kind: 'NO_LICENCE' }; }
  const verified = Number(await SecureStore.getItemAsync(K.verified)) || 0;
  const st = licenceState(claims, now, verified, seen);
  if (st !== 'CLOCK_TAMPER') await SecureStore.setItemAsync(K.seen, String(Math.max(seen, now)));
  return { kind: st, claims, daysLeft: Math.max(0, Math.ceil(claims.graceDays - (now - verified) / 86400000)) };
}
export const clearLicence = async () => { for (const k of [K.token, K.verified]) await SecureStore.deleteItemAsync(k).catch(() => {}); };

/** Trial info derived from the gate (null when the user holds a paid licence). */
export function trialInfo(g: Gate | null): { daysLeft: number; endsAt: number } | null {
  if (!hasClaims(g) || g.claims.status !== 'TRIAL' || g.claims.exp == null) return null;
  return { endsAt: g.claims.exp * 1000, daysLeft: Math.max(0, Math.ceil((g.claims.exp * 1000 - Date.now()) / 86400000)) };
}

/**
 * Keeps the gate fresh while the app stays open: re-checks whenever the app returns to the foreground and every 30 minutes.
 * Without this a blocked/expired account would keep working until the process was killed.
 */
export function watchLicence(onGate: (g: Gate) => void, minGapMs = 5 * 60000): () => void {
  let last = Date.now(); let stopped = false;
  const refresh = async (force = false) => { if (stopped || (!force && Date.now() - last < minGapMs)) return; last = Date.now(); const g = await checkLicence(); if (!stopped) onGate(g); };
  const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
  const timer = setInterval(() => refresh(), 30 * 60000);
  return () => { stopped = true; sub.remove(); clearInterval(timer); };
}
