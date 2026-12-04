import { describe, expect, it } from 'vitest';
import { routeFor } from './route';
import type { ClaimGate, Gate } from './gate';

const NOW = Date.UTC(2026, 11, 4);
const DAY = 86400000;
const claims = (status: 'ACTIVE' | 'TRIAL', daysLeft: number | null) => ({ uid: 'u', plan: 'Yearly', iat: NOW / 1000, exp: daysLeft === null ? null : (NOW + daysLeft * DAY) / 1000, dev: 'd', graceDays: 14, status });
const ok = (status: 'ACTIVE' | 'TRIAL', daysLeft: number | null, kind: ClaimGate['kind'] = 'OK'): ClaimGate => ({ kind, claims: claims(status, daysLeft), daysLeft: 14 });
const go = (gate: Gate | null, top: string | undefined, o: { authed?: boolean } = {}) => routeFor({ authed: o.authed ?? true, gate, top, now: NOW });

describe('routeFor', () => {
  it('signed out always goes to /auth (and stays there)', () => {
    expect(go(null, 'index', { authed: false })).toBe('/auth');
    expect(go(null, 'auth', { authed: false })).toBeNull();
  });
  it('does nothing until the licence is known', () => expect(go(null, 'auth')).toBeNull());
  it('never moves the user off the reset screen (signed in by the email link or not)', () => {
    expect(go(ok('ACTIVE', 300), 'reset')).toBeNull();
    expect(go({ kind: 'NO_LICENCE' }, 'reset')).toBeNull();
    expect(go(null, 'reset', { authed: false })).toBeNull();
  });

  describe('payment approved -> app (the "still on payment page" bug)', () => {
    it('paid user on /pay is sent to the app', () => expect(go(ok('ACTIVE', 365), 'pay')).toBe('/(tabs)'));
    it('trial user who just paid (gate is now ACTIVE) leaves /pay', () => expect(go(ok('ACTIVE', 365), 'pay')).toBe('/(tabs)'));
    it('after a renewal the new far-off expiry releases /pay', () => expect(go(ok('ACTIVE', 395), 'pay')).toBe('/(tabs)'));
    it('lifetime licence (no expiry) leaves /pay', () => expect(go(ok('ACTIVE', null), 'pay')).toBe('/(tabs)'));
    it('WARN (offline grace running out) still unlocks', () => expect(go(ok('ACTIVE', 200, 'WARN'), 'pay')).toBe('/(tabs)'));
    it('login / locked screens go to the app once unlocked', () => {
      expect(go(ok('ACTIVE', 365), 'auth')).toBe('/(tabs)');
      expect(go(ok('TRIAL', 2), 'locked')).toBe('/(tabs)');
    });
  });

  describe('stays on /pay only when it is useful', () => {
    it('trial user may stay to subscribe early', () => expect(go(ok('TRIAL', 2), 'pay')).toBeNull());
    it('paid user within 30 days of expiry may renew', () => expect(go(ok('ACTIVE', 10), 'pay')).toBeNull());
  });

  describe('not entitled', () => {
    it('no licence (trial over / never paid) -> /pay', () => expect(go({ kind: 'NO_LICENCE', trialEnded: true }, 'index')).toBe('/pay'));
    it('expired subscription -> /pay to renew', () => expect(go(ok('ACTIVE', -3, 'EXPIRED'), '(tabs)')).toBe('/pay'));
    it('already on /pay -> stay', () => expect(go({ kind: 'NO_LICENCE' }, 'pay')).toBeNull());
    it.each(['BLOCKED', 'LOCKED_OFFLINE', 'CLOCK_TAMPER'] as const)('%s -> /locked', (kind) => expect(go(ok('ACTIVE', 100, kind), 'index')).toBe('/locked'));
    it('device limit -> /locked', () => expect(go({ kind: 'DEVICE_LIMIT' }, 'pay')).toBe('/locked'));
    it('backup stays reachable while locked or unpaid', () => {
      expect(go({ kind: 'DEVICE_LIMIT' }, 'backup')).toBeNull();
      expect(go({ kind: 'NO_LICENCE' }, 'backup')).toBeNull();
    });
  });
});
