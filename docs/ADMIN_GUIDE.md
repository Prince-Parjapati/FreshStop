# Admin guide (daily routine)
1. Open the admin site → **Approvals**. New payments appear instantly (live) and within 15 s at worst.
2. Check the UTR against your UPI app. Warnings show for amount mismatch / duplicate UTR.
3. **Approve** (the licence issues instantly; renewals extend from the current expiry, so early payers lose nothing) or **Reject** with a reason. Use the WhatsApp button to message the customer. A blocked customer cannot be approved until you unblock them.
4. **Users → click a customer** for their full profile: trial/subscription dates, devices, payments, usage, tickets and your own history.
   - **Grant subscription**: for cash / bank-transfer / goodwill. Enter days (1–3650) and a note; it extends from the current expiry and is written to the audit log.
   - **Block / Unblock**: blocking revokes the licence at once (the app locks on its next check — within minutes while open, or on next launch). Unblocking restores only licences that are still in date; otherwise the customer returns to *Expired* or *Pending*.
   - **Reset devices**: use when a customer changes phone. They log in on the new phone and it registers automatically. (Each subscription is bound to **one** phone unless you raise `max_devices`; a second phone sees "active on another phone".)
5. **Discount codes**, **Announcements**, **Releases** (APK URL + version code; tick *Mandatory* to force an update), **Support** replies, **Settings** (UPI, WhatsApp, price, trial days, maintenance, offline grace days).
6. **Audit** shows every admin action (append-only).

Data privacy: you see usage counts only, never a customer's business data — it lives on their phone.
