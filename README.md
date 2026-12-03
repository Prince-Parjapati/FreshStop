# Mandi Khata (VegMart)

Local-first mandi ERP (Expo/React Native, on-device SQLite) + licensing backend (Supabase) + admin web (Vite/React).

```
apps/mobile      customer Android app (expo-router, expo-sqlite)
apps/admin       admin dashboard (Vite + React + Tailwind)
packages/shared  money/FY/licence/zod/theme (tested)
supabase         migrations + edge functions
```

## Run
```
npm install
npm test                       # shared + mobile data-layer tests
npm run dev -w @mandimart/admin
npm run start -w @mandimart/mobile
```
Copy `.env.example` → set Supabase URL/anon key. See `docs/DEPLOY.md`.

## Status
Feature-complete and aligned with MandiMart: exact-total billing, in-place edits that keep voucher numbers, receivable/payable ageing, Day Book bulk delete, reports, encrypted backup/restore with reminders, PIN lock with brute-force lockout, OTA updates, Hindi/English.
Licensing: server-signed Ed25519 tokens bound to account + device, trial, yearly renewals, UTR approvals, manual grants, device reset, clock-rollback detection, periodic re-verification.
Design: "ink & brass on warm paper" — one palette shared by the app, the PDF slips and the admin console (`packages/shared/src/theme.ts`, `apps/admin/tailwind.config.js`).

See `docs/DEPLOY.md` for the (ordered) migration and release steps.
