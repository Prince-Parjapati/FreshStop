import { describe, expect, it } from 'vitest';
import { parseRecoveryUrl } from './recoveryUrl';

describe('parseRecoveryUrl', () => {
  it('reads tokens from the fragment', () =>
    expect(parseRecoveryUrl('mandimart://reset#access_token=AAA.BBB.CCC&expires_in=3600&refresh_token=RRR&token_type=bearer&type=recovery')).toEqual({ ok: true, accessToken: 'AAA.BBB.CCC', refreshToken: 'RRR' }));
  it('reads tokens from the query string too', () =>
    expect(parseRecoveryUrl('mandimart://reset?access_token=A&refresh_token=R&type=recovery')).toEqual({ ok: true, accessToken: 'A', refreshToken: 'R' }));
  it('an expired / already used link is reported as expired', () =>
    expect(parseRecoveryUrl('mandimart://reset#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')).toEqual({ ok: false, reason: 'expired' }));
  it('rejects links of another type (e.g. sign-up confirmation)', () =>
    expect(parseRecoveryUrl('mandimart://reset#access_token=A&refresh_token=R&type=signup')).toEqual({ ok: false, reason: 'invalid' }));
  it.each([null, undefined, '', 'mandimart://reset', 'mandimart://reset#', 'mandimart://reset#access_token=A'])('rejects %s', (u) =>
    expect(parseRecoveryUrl(u as any)).toEqual({ ok: false, reason: 'invalid' }));
});
