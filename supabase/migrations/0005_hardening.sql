-- 0005 hardening: collision-proof signup, strict device binding, safer admin RPCs, payment spam guard. Idempotent.

-- 1. Signup can no longer fail on a random user_code collision (previously: "Database error saving new user").
create or replace function gen_user_code() returns text language plpgsql volatile set search_path = public as $$
declare c text; n int := 0;
begin
  loop
    c := 'MK-' || lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from profiles where user_code = c);
    n := n + 1; if n > 50 then c := 'MK-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)); exit; end if;
  end loop;
  return c;
end $$;
revoke execute on function gen_user_code() from public, anon, authenticated;

create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, full_name, shop_name, phone, email, city, language, user_code)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name',''), 80), left(coalesce(new.raw_user_meta_data->>'shop_name',''), 80),
          nullif(left(new.raw_user_meta_data->>'phone',''), 15), new.email, left(new.raw_user_meta_data->>'city', 60),
          case when new.raw_user_meta_data->>'language' in ('hi','en') then new.raw_user_meta_data->>'language' else 'hi' end, gen_user_code());
  return new;
end $$;

-- 2. Users can never touch privileged columns. Device count / trial dates change only inside trusted RPCs.
create or replace function guard_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and auth.uid() is not null then
    new.status := old.status; new.role := old.role; new.user_code := old.user_code; new.id := old.id;
    new.referred_by := old.referred_by; new.created_at := old.created_at;
    if coalesce(current_setting('app.trusted', true), '') <> '1' then
      new.trial_started_at := old.trial_started_at; new.trial_ends_at := old.trial_ends_at; new.device_count := old.device_count;
    end if;
  end if;
  return new;
end $$;

-- 3. Device binding. Fixes: (a) a device an admin had reset could re-activate itself past the limit,
-- (b) accounts without a paid licence (trial) had an unlimited device count, (c) device_count never updated.
create or replace function register_device(p_hash text, p_model text, p_os text, p_version text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); lim int; others int;
begin
  if uid is null then raise exception 'auth'; end if;
  if p_hash is null or length(p_hash) < 16 or length(p_hash) > 128 then raise exception 'bad device'; end if;
  perform 1 from profiles where id = uid for update;   -- serialise concurrent registrations of one account
  select max_devices into lim from licences
    where user_id = uid and status = 'ACTIVE' and (expires_at is null or expires_at > now())
    order by (expires_at is null) desc, expires_at desc nulls first limit 1;
  lim := greatest(coalesce(lim, 1), 1);
  select count(*) into others from devices where user_id = uid and is_active and device_id_hash <> p_hash;
  if others >= lim then return jsonb_build_object('ok', false, 'reason', 'DEVICE_LIMIT'); end if;
  insert into devices(user_id, device_id_hash, model, os, app_version) values (uid, p_hash, left(p_model, 60), left(p_os, 30), left(p_version, 20))
    on conflict (user_id, device_id_hash) do update set last_seen = now(), is_active = true, model = excluded.model, os = excluded.os, app_version = excluded.app_version;
  perform set_config('app.trusted', '1', true);
  update profiles set device_count = (select count(*) from devices where user_id = uid and is_active), app_version = left(p_version, 20), last_seen_at = now() where id = uid;
  return jsonb_build_object('ok', true);
end $$;

-- 4. Approving cannot silently un-block a blocked customer.
create or replace function approve_payment(p_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r payment_requests; pl plans; base timestamptz; lifetime boolean; new_exp timestamptz; st user_status;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  select * into r from payment_requests where id = p_id for update;
  if r.id is null or r.status not in ('SUBMITTED','INFO_NEEDED') then raise exception 'not reviewable'; end if;
  select status into st from profiles where id = r.user_id;
  if st = 'BLOCKED' then raise exception 'user is blocked: unblock first'; end if;
  select * into pl from plans where id = r.plan_id;
  select exists(select 1 from licences where user_id = r.user_id and status = 'ACTIVE' and expires_at is null) into lifetime;
  select max(expires_at) into base from licences where user_id = r.user_id and status = 'ACTIVE' and expires_at > now();
  new_exp := case when lifetime or pl.duration_days is null then null else coalesce(base, now()) + make_interval(days => pl.duration_days) end;
  update payment_requests set status='APPROVED', reviewed_by=auth.uid(), reviewed_at=now(), admin_note=p_note where id=p_id;
  insert into licences(user_id, plan_id, expires_at, issued_by) values (r.user_id, r.plan_id, new_exp, auth.uid());
  update profiles set status='ACTIVE' where id = r.user_id;
  if r.discount_code is not null then update discount_codes set used = used + 1 where upper(code) = upper(r.discount_code); end if;
  insert into audit_log(actor_id, action, entity, entity_id, meta) values (auth.uid(),'approve_payment','payment_requests',p_id::text, jsonb_build_object('user',r.user_id,'utr',r.utr,'amount',r.amount_paise,'expires_at',new_exp));
end $$;

-- 5. Block / unblock. Unblocking restores only licences that are still in date; a customer with no valid licence goes back to
-- EXPIRED (had one) or PENDING (never paid) instead of showing "ACTIVE" with nothing behind it. Admins cannot lock themselves out.
create or replace function set_user_status(p_user uuid, p_status user_status, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare final user_status := p_status;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_user = auth.uid() then raise exception 'cannot change your own status'; end if;
  if p_status = 'BLOCKED' then
    update licences set status='REVOKED', revoked_reason=p_reason where user_id=p_user and status='ACTIVE';
  elsif p_status = 'ACTIVE' then
    update licences set status='ACTIVE', revoked_reason=null where user_id=p_user and status='REVOKED' and (expires_at is null or expires_at > now());
    if not exists (select 1 from licences where user_id=p_user and status='ACTIVE' and (expires_at is null or expires_at > now())) then
      final := case when exists (select 1 from licences where user_id=p_user) then 'EXPIRED' else 'PENDING' end;
    end if;
  end if;
  update profiles set status = final where id = p_user;
  insert into audit_log(actor_id, action, entity, entity_id, meta) values (auth.uid(),'set_user_status','profiles',p_user::text, jsonb_build_object('requested',p_status,'applied',final,'reason',p_reason));
end $$;

-- 6. Manual grant (cash / bank-transfer / goodwill). Extends from the current expiry, never shortens.
create or replace function admin_grant_licence(p_user uuid, p_days int, p_note text default null, p_max_devices int default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
declare base timestamptz; new_exp timestamptz; st user_status; pid uuid;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_days is null or p_days < 1 or p_days > 3650 then raise exception 'days must be 1..3650'; end if;
  select status into st from profiles where id = p_user;
  if st is null then raise exception 'user not found'; end if;
  if st = 'BLOCKED' then raise exception 'user is blocked: unblock first'; end if;
  if exists (select 1 from licences where user_id = p_user and status = 'ACTIVE' and expires_at is null) then raise exception 'already has a lifetime licence'; end if;
  select max(expires_at) into base from licences where user_id = p_user and status = 'ACTIVE' and expires_at > now();
  new_exp := coalesce(base, now()) + make_interval(days => p_days);
  select id into pid from plans where is_active order by created_at desc limit 1;
  insert into licences(user_id, plan_id, expires_at, issued_by, max_devices) values (p_user, pid, new_exp, auth.uid(), greatest(coalesce(p_max_devices, 1), 1));
  update profiles set status = 'ACTIVE' where id = p_user;
  insert into audit_log(actor_id, action, entity, entity_id, meta) values (auth.uid(), 'grant_licence', 'profiles', p_user::text, jsonb_build_object('days', p_days, 'note', p_note, 'expires_at', new_exp));
  return jsonb_build_object('expires_at', new_exp);
end $$;

-- 7. Move a customer to a new phone: deactivates every bound device (they re-register on next launch).
create or replace function admin_reset_devices(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update devices set is_active = false where user_id = p_user;
  update profiles set device_count = 0 where id = p_user;
  insert into audit_log(actor_id, action, entity, entity_id, meta) values (auth.uid(), 'reset_devices', 'profiles', p_user::text, '{}'::jsonb);
end $$;

revoke execute on function admin_grant_licence(uuid, int, text, int), admin_reset_devices(uuid) from public, anon;
grant execute on function admin_grant_licence(uuid, int, text, int), admin_reset_devices(uuid) to authenticated;

-- 8. Payment spam guard: at most 3 open submissions and 8 in 24 h per customer.
create or replace function limit_payment_submissions() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then return new; end if;
  if (select count(*) from payment_requests where user_id = new.user_id and status in ('SUBMITTED','INFO_NEEDED')) >= 3 then
    raise exception 'You already have payments waiting for review. Please wait for approval.'; end if;
  if (select count(*) from payment_requests where user_id = new.user_id and created_at > now() - interval '24 hours') >= 8 then
    raise exception 'Too many payment submissions today. Please contact support.'; end if;
  return new;
end $$;
drop trigger if exists trg_limit_payments on payment_requests;
create trigger trg_limit_payments before insert on payment_requests for each row execute function limit_payment_submissions();

create index if not exists devices_user_active on devices(user_id) where is_active;
create index if not exists licences_user_status on licences(user_id, status, expires_at);

-- Optional hourly job once pg_cron is enabled:  select cron.schedule('expire-licences','0 * * * *', $$ select expire_licences() $$);
