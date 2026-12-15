# Manual StampUp database upgrade

Use only project **vewjbykpeutrjigkhxvo**. No script in the application startup, GitHub Actions or test suite applies a remote migration.

## Before running the setup

1. Open the [StampUp SQL Editor](https://supabase.com/dashboard/project/vewjbykpeutrjigkhxvo/sql/new). Check the project reference. Back up the database. Keep any old browser records and local demo directories until you have reconciled them.
2. The business tables live in **stamp**. In Table Editor, use the schema selector above the table list to switch from public to stamp. If the private schema is unavailable there, inspect it through SQL Editor. Keep stamp out of the exposed Data API schemas. Do not duplicate the tables under public.
3. Run [verify_database.sql](verify_database.sql) to capture a baseline. Its detail queries are for the database operator. The final summary omits names and contact information. Before this upgrade the two sync flags can be false.

## Apply and check

1. Paste the entire [stampup_complete_setup.sql](stampup_complete_setup.sql) into a new SQL Editor query. Run it once as the project database owner. Keep BEGIN and COMMIT together. It creates missing objects, updates the RPC and triggers and keeps existing business data and settings. No sample accounts, appointments, roles or rewards are inserted. The default five-badge rule, one referral credit and haircut service apply through the existing salon registration logic. If any statement fails, stop, roll back the transaction and review the reported error.
2. Run [verify_database.sql](verify_database.sql) again. Expect 18 private tables and 18 protected tables. Compare the membership, revenue, transaction, reward and badge results with your baseline. No records should disappear. Check that anonymous_blocked, signed_in_rpc and sync_table_secured are true. The duplicate/missing visit credit query should return no rows.
3. The public table **stampup_changes** carries only the signed-in account's own revision and change timestamp. The setup adds this table to the existing supabase_realtime publication when available. If realtime_published is false, enable only public.stampup_changes for Postgres Changes in Database → Publications. Leave business tables private.
4. Existing email OTP configuration and approved roles are retained. Use the project's public URL and publishable key in .env.local for development and the existing GitHub Actions secret for Pages. The frontend accepts only this project. No service role key belongs in the browser.
5. Deploy the updated client after verification. Check customer sign-in on two devices with the same verified email and salon, compare the membership code, then sign in separately as the approved owner. Confirm a genuine eligible payment once, collect the QR, and check the refreshed card, owner history and recorded revenue. Do not create fictitious payments in production. Reusing a consumed code must fail. Test logout, refresh and sign-in using a new browser profile so the original data stays intact.

The app updates the initiating browser after writes and reloads authorized records on Realtime signals, visibility changes, focus and reconnection. It periodically checks the server when Realtime is unavailable. A database failure displays an error. The Supabase SDK keeps the authentication session on the device. Neither account access nor business history is derived from browser preferences.

The standalone setup includes the changes in migration 004. Do not run all numbered files again or apply both installation methods. Manual SQL Editor execution does not update the Supabase CLI migration history. Keep a record of the applied version before any future CLI migration. To regenerate the bundled SQL locally, use npm run sql:setup.

Only if genuine records exist outside Supabase, follow [optional local recovery](LOCAL_MIGRATION.md) separately. The receipt recovery template is excluded from setup and rolls back by default.
