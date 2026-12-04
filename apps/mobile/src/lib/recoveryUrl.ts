export type Recovery = { ok: true; accessToken: string; refreshToken: string } | { ok: false; reason: 'expired' | 'invalid' };
/**
 * Reads the link Supabase redirects to after the user taps "Reset password" in the email:
 *   mandimart://reset#access_token=…&refresh_token=…&type=recovery        (valid)
 *   mandimart://reset#error=access_denied&error_code=otp_expired&…         (used or expired link)
 * The values live in the URL fragment (or the query string on some clients).
 */
export function parseRecoveryUrl(url: string | null | undefined): Recovery {
  if (!url) return { ok: false, reason: 'invalid' };
  const i = url.search(/[#?]/);
  if (i < 0) return { ok: false, reason: 'invalid' };
  const p = new URLSearchParams(url.slice(i + 1).replace(/#/g, '&'));
  const err = p.get('error_code') ?? p.get('error');
  if (err) return { ok: false, reason: /expired|denied/i.test(err) || /expired/i.test(p.get('error_description') ?? '') ? 'expired' : 'invalid' };
  const accessToken = p.get('access_token'); const refreshToken = p.get('refresh_token');
  if (!accessToken || !refreshToken || (p.get('type') && p.get('type') !== 'recovery')) return { ok: false, reason: 'invalid' };
  return { ok: true, accessToken, refreshToken };
}
