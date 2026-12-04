-- 0007: encrypted cloud backup of each customer's books. Free-plan friendly (uses Storage, included in the free tier). Idempotent.
--
-- The phone compresses and ENCRYPTS the books with a passphrase only the customer knows, then uploads the ciphertext here,
-- so neither the database nor the admin can read business data. A new phone downloads the newest copy and decrypts it.
-- Limits keep one account from using up the free quota: 15 MB per file, at most 6 files per customer (the app keeps 3).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('backups', 'backups', false, 15 * 1024 * 1024, array['application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists backups_own_select on storage.objects;
drop policy if exists backups_own_insert on storage.objects;
drop policy if exists backups_own_delete on storage.objects;

-- Files live under "<user id>/<timestamp>.mkbackup". Nobody (admins included) can see another customer's folder.
create policy backups_own_select on storage.objects for select to authenticated
  using (bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text);

create policy backups_own_delete on storage.objects for delete to authenticated
  using (bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text);

-- Upload: own folder only, not for blocked accounts, and never more than 6 files. No update policy: every backup is a new file.
create policy backups_own_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status <> 'BLOCKED')
    and (select count(*) from storage.objects o where o.bucket_id = 'backups' and (storage.foldername(o.name))[1] = auth.uid()::text) < 6
  );
