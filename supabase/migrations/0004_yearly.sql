-- Yearly subscription (replaces the one-time lifetime licence). Idempotent.
-- Existing lifetime licences (expires_at is null) stay valid: they are grandfathered.
update plans set name = 'Yearly', duration_days = 365 where duration_days is null and name = 'Lifetime';

-- Renewals: ACTIVE or EXPIRED customers must be able to pay again (previously only PENDING/REJECTED could).
drop policy if exists pay_own_insert on payment_requests;
create policy pay_own_insert on payment_requests for insert with check (
  user_id = auth.uid() and status = 'SUBMITTED'
  and exists (select 1 from profiles p where p.id = auth.uid() and p.status <> 'BLOCKED'));

-- Approval issues a 365-day licence. A renewal while the licence is still running extends from the current expiry,
-- so paying early never loses days. Lifetime (no-expiry) customers keep no-expiry.
create or replace function approve_payment(p_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r payment_requests; pl plans; base timestamptz; lifetime boolean; new_exp timestamptz;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  select * into r from payment_requests where id = p_id for update;
  if r.id is null or r.status not in ('SUBMITTED','INFO_NEEDED') then raise exception 'not reviewable'; end if;
  select * into pl from plans where id = r.plan_id;
  select exists(select 1 from licences where user_id = r.user_id and status = 'ACTIVE' and expires_at is null) into lifetime;
  select max(expires_at) into base from licences where user_id = r.user_id and status = 'ACTIVE' and expires_at > now();
  new_exp := case when lifetime or pl.duration_days is null then null
                  else coalesce(base, now()) + make_interval(days => pl.duration_days) end;
  update payment_requests set status='APPROVED', reviewed_by=auth.uid(), reviewed_at=now(), admin_note=p_note where id=p_id;
  insert into licences(user_id, plan_id, expires_at, issued_by) values (r.user_id, r.plan_id, new_exp, auth.uid());
  update profiles set status='ACTIVE' where id = r.user_id;
  if r.discount_code is not null then update discount_codes set used = used + 1 where upper(code) = upper(r.discount_code); end if;
  insert into audit_log(actor_id, action, entity, entity_id, meta) values (auth.uid(),'approve_payment','payment_requests',p_id::text, jsonb_build_object('user',r.user_id,'utr',r.utr,'amount',r.amount_paise,'expires_at',new_exp));
end $$;

-- Optional hourly job (pg_cron): mark lapsed licences/customers as EXPIRED.
create or replace function expire_licences() returns void language sql security definer set search_path = public as $$
  update licences set status='EXPIRED' where status='ACTIVE' and expires_at < now();
  update profiles p set status='EXPIRED' where p.status='ACTIVE' and p.role='user'
    and not exists (select 1 from licences l where l.user_id=p.id and l.status='ACTIVE');
$$;
revoke execute on function expire_licences() from public, anon, authenticated;
