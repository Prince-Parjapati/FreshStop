# Deploy

## 1. Supabase (once, then on every backend change)
1. Create a Supabase project. Apply **all** migrations in order — `supabase db push`, or paste each file into the SQL editor:
   `0001_licensing` → `0002_discounts_support` → `0003_trial` → `0004_yearly` → `0005_hardening` → `0006_signup_fix` → `0007_cloud_backup`.
   **0006 is mandatory:** without it every new registration fails with "Database error saving new user" (bug in 0005's signup trigger).
   **0007 enables cloud backup** (private `backups` Storage bucket, free plan; encrypted on the phone, 15 MB/file, max 6 files/user). Without it the app's cloud backup uploads fail.
2. Enable `pg_cron` and schedule the hourly expiry job:
   `select cron.schedule('expire-licences','0 * * * *', $$ select expire_licences() $$);`
3. Auth → Providers → Email: keep **Confirm email** ON (the app tells new users to open the link). Auth → URL configuration: set your site URL.
   **Password reset:** the email's link opens the app (`mandimart://reset`). Auth → URL Configuration → Redirect URLs must contain `mandimart://reset` (already set for this project). Email *templates* cannot be edited on the free plan with the default mailer, so the default link email is used as is.
   Supabase's built-in mailer is rate-limited to a few emails per hour: set up custom SMTP (Auth → SMTP Settings) before real customers use sign-up/reset.
4. Licence keypair (keep the private seed secret, ship the public key in the app):
   `node -e "const n=require('tweetnacl');const k=n.sign.keyPair();console.log('PRIV(seed)',Buffer.from(k.secretKey.slice(0,32)).toString('base64'));console.log('PUB(hex)',Buffer.from(k.publicKey).toString('hex'))"`
5. `supabase secrets set LICENCE_PRIVATE_KEY=<seed b64>` then `supabase functions deploy get-licence`.
   **Deploy the function and migration 0005 together.** The new app build asks the server for `server_time` and a `DEVICE_LIMIT` reason; both are backward compatible with the old app.
6. Create your admin user (Auth → Add user), then: `update profiles set role='admin', status='ACTIVE' where email='you@x.com';`
7. Verify: `supabase test db` (pgTAP, `supabase/tests/rls.test.sql`).

## 2. Admin web
Build `npm run build -w @mandimart/admin` (output `apps/admin/dist`) and host it (GitHub Pages / Cloudflare Pages / Vercel) with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## 3. Mobile app
- Env: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_LICENCE_PUBLIC_KEY` (hex from step 4).
- **JavaScript-only changes ship over the air:** `eas update --branch apk` (the installed app's channel is `apk`; a different branch name reaches nobody) reaches every installed 1.0.0 app (runtime version = app version). The app downloads it on launch / when reopened and applies it automatically — users install nothing. CI does this on every push to `main` (`.github/workflows/mobile-release.yml`, needs the `EXPO_TOKEN` secret).
- **New icon and splash are native assets:** they appear only after a fresh APK build (`eas build -p android --profile production`). Bump `version` in `app.json` only when native code changes; that starts a new OTA lane, so old installs must update the APK first.
- A new APK is only needed when native code or the `version` in `app.json` changes. Run **Actions → Mobile release → Run workflow → build_apk** (or locally `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/release-apk.mjs "what changed"`): it builds on EAS, publishes a GitHub Release and registers it in `app_versions`, so installed apps show "New version available" (blocking if you mark it mandatory in Admin → Releases). Extra secrets for the APK job: `ANDROID_KEYSTORE_B64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` (the SAME key the installed apps were signed with) and `SUPABASE_SERVICE_ROLE_KEY`.

## 4. Admin → Settings
UPI ID/name, WhatsApp number, price (Plans), trial days (default 3), offline grace days (default 14), maintenance switch.

Note: licence tokens are Ed25519-signed by the server and verified on the phone; they are bound to the account **and** the phone, so a copied token or a signed-out account never unlocks another user. Client-side checks deter sharing; no app can be fully crack-proof.
