-- Run with: supabase test db   (pgTAP). Proves tenant isolation + admin-only RPCs.
begin;
select plan(27);
insert into auth.users(id, email, instance_id, aud, role) values
 ('00000000-0000-0000-0000-0000000000a1','a@t.io','00000000-0000-0000-0000-000000000000','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000b2','b@t.io','00000000-0000-0000-0000-000000000000','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000c3','admin@t.io','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
update profiles set role='admin', status='ACTIVE' where id='00000000-0000-0000-0000-0000000000c3';
insert into payment_requests(user_id, amount_paise, utr, payer_name) values ('00000000-0000-0000-0000-0000000000b2', 350000, 'UTR12345678', 'B');

-- signup trigger (regression: 0005 made EVERY signup fail on nullif(left(phone,''),15))
insert into auth.users(id, email, instance_id, aud, role, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000d4','d@t.io','00000000-0000-0000-0000-000000000000','authenticated','authenticated','{"full_name":"D","shop_name":"S","phone":"98765 43210","city":"Pune"}'),
 ('00000000-0000-0000-0000-0000000000e5','e@t.io','00000000-0000-0000-0000-000000000000','authenticated','authenticated','{"phone":"9876543210"}'),
 ('00000000-0000-0000-0000-0000000000f6','f@t.io','00000000-0000-0000-0000-000000000000','authenticated','authenticated','{}');
select is((select phone from profiles where id='00000000-0000-0000-0000-0000000000d4'), '9876543210', 'signup stores a normalised phone');
select is((select count(*)::int from profiles where id in ('00000000-0000-0000-0000-0000000000e5','00000000-0000-0000-0000-0000000000f6')), 2, 'signup never fails (duplicate / missing phone)');
select is((select phone from profiles where id='00000000-0000-0000-0000-0000000000e5'), null, 'second account with the same phone keeps the account, without the number');
select is(phone_in_use('+91 98765-43210'), true, 'phone_in_use sees a registered number');
select is(phone_in_use('7000000000'), false, 'phone_in_use is false for a free number');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from profiles), 1, 'user A sees only own profile');
select is((select count(*)::int from payment_requests), 0, 'user A cannot see B payments');
select throws_ok($$select approve_payment(gen_random_uuid())$$, 'forbidden', 'non-admin cannot approve');
select throws_ok($$select set_user_status('00000000-0000-0000-0000-0000000000b2','ACTIVE')$$, 'forbidden', 'non-admin cannot change status');
update profiles set status='ACTIVE', role='admin' where id='00000000-0000-0000-0000-0000000000a1';
select is((select status::text from profiles where id='00000000-0000-0000-0000-0000000000a1'), 'PENDING', 'user cannot self-activate');
select is((select role::text from profiles where id='00000000-0000-0000-0000-0000000000a1'), 'user', 'user cannot self-promote');
select throws_ok($$insert into payment_requests(user_id, amount_paise, utr, payer_name) values ('00000000-0000-0000-0000-0000000000b2', 350000, 'UTR99999999', 'x')$$, '42501', null, 'cannot insert payment for another user');
select throws_ok($$select admin_grant_licence('00000000-0000-0000-0000-0000000000b2', 30)$$, 'forbidden', 'non-admin cannot grant licences');
select throws_ok($$select admin_reset_devices('00000000-0000-0000-0000-0000000000b2')$$, 'forbidden', 'non-admin cannot reset devices');
select is((register_device('hash-device-aaaaaaaaaa','x','a','1')->>'ok')::boolean, true, 'first device registers');
select is((register_device('hash-device-bbbbbbbbbb','x','a','1')->>'reason'), 'DEVICE_LIMIT', 'second device is refused (limit 1)');
select is((select device_count from profiles where id='00000000-0000-0000-0000-0000000000a1'), 1, 'device_count is maintained');
-- cloud backup storage policies (0007)
reset role;
set local request.jwt.claims = '{}';
update profiles set status='BLOCKED' where id='00000000-0000-0000-0000-0000000000f6';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}';
select lives_ok($$insert into storage.objects(bucket_id, name) values ('backups','00000000-0000-0000-0000-0000000000d4/2026-12-04T10-00-00Z.mkbackup')$$, 'user can upload into own backup folder');
select throws_ok($$insert into storage.objects(bucket_id, name) values ('backups','00000000-0000-0000-0000-0000000000e5/x.mkbackup')$$, '42501', null, 'user cannot upload into another folder');
select throws_ok($$insert into storage.objects(bucket_id, name) values ('backups','x.mkbackup')$$, '42501', null, 'user cannot upload outside a user folder');
select lives_ok($$insert into storage.objects(bucket_id, name) select 'backups','00000000-0000-0000-0000-0000000000d4/f'||g||'.mkbackup' from generate_series(1,5) g$$, 'user can reach 6 files');
select throws_ok($$insert into storage.objects(bucket_id, name) values ('backups','00000000-0000-0000-0000-0000000000d4/f7.mkbackup')$$, '42501', null, 'a 7th backup file is refused (free-quota guard)');
select is((select count(*)::int from storage.objects where bucket_id='backups'), 6, 'user sees exactly own files');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e5","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id='backups'), 0, 'another user sees none of those files');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f6","role":"authenticated"}';
select throws_ok($$insert into storage.objects(bucket_id, name) values ('backups','00000000-0000-0000-0000-0000000000f6/a.mkbackup')$$, '42501', null, 'blocked account cannot upload');
reset role;
select is((select public from storage.buckets where id='backups'), false, 'backup bucket is private');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}';
select is((select count(*)::int from payment_requests), 1, 'admin sees all payments');
select * from finish();
rollback;
