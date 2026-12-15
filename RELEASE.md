# Release checklist

## Verified locally

- [x] TypeScript and production bundling, session restoration and no demo endpoint or seeded phone strings in the production JS.
- [x] SQL runs on local PGlite with simulated verified identities. Tests exercise duplicate and racing claims, direct collection, expiration, rule changes, cycle reset, access checks, reversal and referral logic.
- [x] Edge desktop 1440 px and emulated mobile 375 px layout checks. Browser journey at 390 px with a manual payment code and with a synthetic camera stream.
- [x] Production preview offline fallback and disabled outbound marketing checks.

## Security gates before real data

- [ ] Run supabase/stampup_complete_setup.sql manually on the existing StampUp project after backup. Verify using supabase/verify_database.sql. Verify anonymous and authenticated PostgREST roles cannot read private tables, write ledger entries or claim another membership. Test ownership revocation, email changes and salon deactivation. Review SECURITY DEFINER grants and schema privileges with a database administrator.
- [ ] Race real independent PostgreSQL sessions for the same claim, owner fallback, refund and redemption. PGlite serializes its single connection. Inspect ledger totals after disconnects and retries. Reconcile payments against receipts and recheck history before retrying an ambiguous network failure.
- [ ] Configure OTP quotas, abuse protections and monitoring. The application limits audited actions including rejected QR attempts to 60 per actor per minute. This does not throttle every read, malformed request or Auth call. Add deployment-level request controls. Test recovery and expired sessions. Consider stronger authentication for privileged users.
- [ ] Keep secrets outside Vite and source control. Review dependency advisories, browser security headers, logo hosting, CSP and data exports. Use HTTPS. Confirm access to a dedicated trusted project and separate staging data. Configure backups and run restore exercises.
- [ ] Document consent, retention, deletion, staff access and incident procedures. Save only volunteered style notes. Restrict CSVs, PNGs and device access. Verify local privacy, messaging and sender registration obligations before launching.

## Operational checks

- [ ] Test real email delivery to an organization team member and then verify custom SMTP with an external inbox. Browser tests intercept Auth requests.
- [ ] Test iOS Safari and Android Chrome camera permission, scanning printed and on-screen codes, saved card readability, install flow, browser refresh, photo loading and screen readers. Cross-origin logo hosting needs CORS permission for PNG export. Review the image license and replace sample branding as appropriate.
- [ ] Check INR pricing, location, dates, cycle caps, milestone value, reversal exceptions and projected reward costs with the salon. Owner registration creates an unverified counter membership. Use customer self-registration when a referral code should be applied.
- [ ] Verify Realtime with two signed-in sessions and the manual refresh control. The audit view returns the latest 200 records. Add pagination, server aggregates and a fixed business timezone for larger or multi-region deployments. Billing, employee login, automatic first-visit discounts and background message scheduling are outside the current implementation.
- [ ] Deploy only after approval. Smoke-test the published origin, cache updates, Auth redirects, deep links and printed QR. Plan rollback before taking real payments.

## Optional outbound integration

The in-app inbox records badge, referral, unlock and redemption events. Expiry reminders appear within seven days. Birthday greetings and 30-day revisit prompts are computed when the dashboard opens with marketing consent. They do not run in the background.

supabase/functions/_shared/whatsapp.ts is an inactive server-only adapter. No route or job invokes it. To enable later, provision an approved template and Meta phone ID. Use a trusted worker that checks the current active salon, recipient and fresh consent, authenticates the job, deduplicates deliveries, supports opt-out and logs redacted status. Pass token, phoneId, version, template and language from server secrets only. Obtain explicit owner approval before passing enabled as the string true. Test with a sandbox first. Never accept a recipient or consent flag directly from the browser.
