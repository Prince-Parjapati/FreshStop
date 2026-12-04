-- 0006: fix signup (was failing for EVERY new user) + friendlier duplicate-phone handling. Idempotent.
--
-- Bug: 0005's handle_new_user() had  nullif(left(phone,''), 15)  (arguments swapped) -> "invalid input syntax for type integer: ''"
-- -> the auth.users insert rolled back -> the app showed "Database error saving new user" for every registration.

create or replace function normalize_phone(p text) returns text language sql immutable as $$
  select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), '')
$$;

create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare ph text := normalize_phone(new.raw_user_meta_data->>'phone');
begin
  -- Never block an account over a phone clash: the app checks phone_in_use() first; if two people race, the second keeps the account
  -- but without the number (support can add it), instead of failing the whole signup.
  if ph is not null and exists (select 1 from profiles where phone = ph) then ph := null; end if;
  insert into profiles(id, full_name, shop_name, phone, email, city, language, user_code)
  values (new.id,
          left(coalesce(new.raw_user_meta_data->>'full_name', ''), 80),
          left(coalesce(new.raw_user_meta_data->>'shop_name', ''), 80),
          ph, new.email,
          nullif(left(coalesce(new.raw_user_meta_data->>'city', ''), 60), ''),
          case when new.raw_user_meta_data->>'language' in ('hi', 'en') then new.raw_user_meta_data->>'language' else 'hi' end,
          gen_user_code());
  return new;
end $$;

-- Lets the registration screen say "this mobile number is already registered" BEFORE calling signUp.
-- Returns only a boolean (no profile data). Rate limiting is Supabase's own API rate limit.
create or replace function phone_in_use(p_phone text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where phone = normalize_phone(p_phone))
$$;
revoke execute on function phone_in_use(text) from public;
grant execute on function phone_in_use(text) to anon, authenticated;
