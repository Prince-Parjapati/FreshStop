# Deploy

## 1. Supabase (once, then on every backend change)
1. Create a Supabase project. Apply **all** migrations in order — `supabase db push`, or paste each file into the SQL editor:
   `0001_licensing` → `0002_discounts_support` → `0003_trial` → `0004_yearly` → `0005_hardening`.
2. Enable `pg_cron` and schedule the hourly expiry job:
   `select cron.schedule('expire-licences','0 * * * *', $$ select expire_licences() $$);`
3. Auth → Providers → Email: keep **Confirm email** ON (the app tells new users to open the link). Auth → URL configuration: set your site URL.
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
- **JavaScript-only changes ship over the air:** `eas update --branch production` reaches every installed 1.0.0 app (runtime version = app version). The app downloads it in the background and shows an "Update ready" banner on Home / More.
- **New icon and splash are native assets:** they appear only after a fresh APK build (`eas build -p android --profile production`). Bump `version` in `app.json` only when native code changes; that starts a new OTA lane, so old installs must update the APK first.
- Publish the APK (GitHub Releases) and add the row in Admin → Releases (version code, URL, *Mandatory* if needed).

## 4. Admin → Settings
UPI ID/name, WhatsApp number, price (Plans), trial days (default 3), offline grace days (default 14), maintenance switch.

Note: licence tokens are Ed25519-signed by the server and verified on the phone; they are bound to the account **and** the phone, so a copied token or a signed-out account never unlocks another user. Client-side checks deter sharing; no app can be fully crack-proof.
