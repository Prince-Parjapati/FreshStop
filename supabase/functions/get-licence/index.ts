// Deno Edge Function: returns an Ed25519-signed licence token for the caller + device.
// Secrets: LICENCE_PRIVATE_KEY (base64 32-byte seed), SUPABASE_URL, SUPABASE_ANON_KEY
// The token is only ever minted from server-side state: the client cannot influence plan, expiry or status.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nacl from 'https://esm.sh/tweetnacl@1.0.3';

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)));
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info' };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
const secs = (d: string | Date) => Math.floor(new Date(d).getTime() / 1000);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return json({ error: 'unauthorized' }, 401);
  const { deviceHash } = await req.json().catch(() => ({}));
  if (!deviceHash || typeof deviceHash !== 'string' || deviceHash.length < 16 || deviceHash.length > 128) return json({ error: 'bad request' }, 400);
  const now = new Date(); const serverTime = secs(now);

  const [{ data: prof, error: e1 }, { data: lics, error: e2 }, { data: dev, error: e3 }, { data: gs }] = await Promise.all([
    sb.from('profiles').select('status').eq('id', u.user.id).single(),
    sb.from('licences').select('*, plans(name)').eq('user_id', u.user.id).order('issued_at', { ascending: false }),
    sb.from('devices').select('is_active').eq('user_id', u.user.id).eq('device_id_hash', deviceHash).maybeSingle(),
    sb.from('public_settings').select('value').eq('key', 'licence_grace_days').maybeSingle(),
  ]);
  // A failed lookup is NOT "no licence": answering 5xx makes the phone keep its cached, signed token instead of locking a paid customer out.
  if (e2 || e3 || (e1 && e1.code !== 'PGRST116')) { console.error('get-licence lookup failed', e1?.message, e2?.message, e3?.message); return json({ error: 'temporarily unavailable' }, 503); }
  if (!prof) return json({ status: 'PENDING', server_time: serverTime });

  // Pick the licence that matters: a running one (lifetime first, then the furthest expiry); otherwise the newest on record.
  const live = (lics ?? []).filter((l) => l.status === 'ACTIVE' && (!l.expires_at || new Date(l.expires_at) > now));
  live.sort((a, b) => (a.expires_at ? secs(a.expires_at) : Infinity) < (b.expires_at ? secs(b.expires_at) : Infinity) ? 1 : -1);
  const lic = live[0] ?? (lics ?? [])[0] ?? null;
  const everPaid = (lics ?? []).length > 0;

  // The free trial only applies to accounts that never held a licence (and costs nothing for paying customers).
  let trialEnds: string | null = null; let trialLive = false;
  if (!everPaid && prof.status !== 'ACTIVE' && prof.status !== 'BLOCKED') {
    const { data: tr } = await sb.rpc('start_trial', { p_hash: deviceHash });
    trialEnds = tr?.trial_ends_at ?? null; trialLive = !!trialEnds && new Date(trialEnds) > now;
  }

  let status: 'ACTIVE' | 'TRIAL' | 'BLOCKED' | 'EXPIRED' | 'NONE' = 'NONE';
  if (prof.status === 'BLOCKED' || lic?.status === 'REVOKED') status = 'BLOCKED';
  else if (lic && (lic.status === 'EXPIRED' || (lic.expires_at && new Date(lic.expires_at) <= now))) status = 'EXPIRED';
  else if (lic && prof.status === 'ACTIVE') status = 'ACTIVE';
  else if (!lic && trialLive) status = 'TRIAL';

  if (status === 'NONE') return json({ status: prof.status, trial_ended: !!trialEnds && !trialLive, trial_ends_at: trialEnds, server_time: serverTime });
  // The phone must be a registered, active device of this account (register_device enforces the per-licence limit).
  if (!dev?.is_active) return json({ status, reason: 'DEVICE_LIMIT', server_time: serverTime });

  const exp = status === 'TRIAL' ? secs(trialEnds!) : lic?.expires_at ? secs(lic.expires_at) : null;
  const claims = {
    uid: u.user.id, plan: status === 'TRIAL' ? 'Free trial' : (lic?.plans?.name ?? 'Yearly'), iat: serverTime, exp,
    dev: deviceHash, graceDays: Math.min(Math.max(Number(gs?.value ?? 14) || 14, 1), 60), status,
  };
  const seed = Uint8Array.from(atob(Deno.env.get('LICENCE_PRIVATE_KEY')!), (c) => c.charCodeAt(0));
  const kp = nacl.sign.keyPair.fromSeed(seed);
  const payload = enc(claims);
  const sig = b64(nacl.sign.detached(new TextEncoder().encode(payload), kp.secretKey));
  return json({ status, token: `${payload}.${sig}`, server_time: serverTime });
});
