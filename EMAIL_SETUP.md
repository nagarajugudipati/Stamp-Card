# StampUp · Supabase dashboard steps

Use only [StampUp project vewjbykpeutrjigkhxvo](https://supabase.com/dashboard/project/vewjbykpeutrjigkhxvo). The live read-only inspection found migrations 001 and 002 in place, no Auth users, profiles, salons or memberships, and an eight-digit email code setting. No remote changes have been made.

## 1. Upgrade the database

In the [SQL Editor](https://supabase.com/dashboard/project/vewjbykpeutrjigkhxvo/sql/new), paste [003_email_identity.sql](supabase/migrations/003_email_identity.sql) in full and run once. Do not rerun the first two files. If applying via the CLI instead, use only the existing StampUp project and skip the manual SQL step. Do not run both methods. Dashboard queries are not recorded as CLI migrations.

The upgrade leaves the old membership UUIDs and histories intact. It accepts only confirmed email identities and links existing accounts by Auth UUID. Phone-only historical records stay unclaimed. If any such records exist by migration time, verify ownership independently and have an administrator explicitly associate the correct UUID. Do not match by phone. Browser-demo data is device-local, outside Supabase and has no verified identity.

## 2. Set email codes

1. Open [Authentication → Sign In / Providers](https://supabase.com/dashboard/project/vewjbykpeutrjigkhxvo/auth/providers). Allow new users to sign up. Keep **Confirm email** on. Open **Email** and enable the provider.
2. Set **Email OTP length** to **6** and **Email OTP expiration** to **600 seconds**. Save. Leave the minimum resend interval at **60 seconds**. Keep the Phone provider disabled. The application timer and template both use ten minutes.
3. Under [Authentication → Emails → Templates](https://supabase.com/dashboard/project/vewjbykpeutrjigkhxvo/auth/templates) edit **Magic Link or OTP** (sometimes **Magic Link**). Set the subject to “Your StampUp sign-in code”. Replace the entire message body with [email-otp.html](supabase/templates/email-otp.html). Save.
4. Edit **Confirm signup** under the same templates. Use “Verify your StampUp email” as the subject and paste the same HTML. Save. Both must contain `{{ .Token }}` and no `{{ .ConfirmationURL }}`. Do not include the code in the subject.
5. In [Authentication → URL Configuration](https://supabase.com/dashboard/project/vewjbykpeutrjigkhxvo/auth/url-configuration) use https://nagarajugudipati.github.io/Stamp-Card/ as Site URL. Codes are entered inside the app, so no callback route is needed.

## 3. Send a test, then configure delivery for customers

With default Supabase mail, use an address listed in the project's organization Team settings. The default service is limited to team addresses and currently two messages per hour, subject to change. Use one message for the first registration and reserve the second for returning login. Do not add customers to the project team.

For public delivery, first verify your sending domain with your chosen SMTP service and publish its required DNS records. Go to **Authentication → Emails → SMTP Settings**, enable custom SMTP, set Sender name to StampUp, enter a verified sender address and the provider's SMTP host, port, username and SMTP password. Use the provider's supported TLS settings. Use 60 seconds as the minimum interval. Save, then review **Authentication → Rate Limits → Email** against your provider's quota. Test first with an external inbox you control. Provider fees may apply. Never put SMTP credentials in Vite, GitHub Pages or chat.

## 4. Bootstrap the empty project

Use the updated local app for the first test. Choose **Get my card** and verify the team member email intended for the platform administrator. Until there is an active salon, the message about no salon is expected. Confirm the identity and verified email in **Authentication → Users**. Copy only the verified admin's UUID, substitute it below and run in the SQL Editor. Expect exactly one returned UUID.

~~~sql
insert into stamp.profiles(id,email,admin)
select id,lower(trim(email)),true from auth.users
where id='VERIFIED_ADMIN_UUID'::uuid
  and email_confirmed_at is not null and email is not null
on conflict(id) do update set admin=true
returning id;
~~~

Close the sign-up dialog. Choose **Log in → Super admin** with the same address. Register the salon with the owner's email and approve that owner. For testing, the same verified address can be assigned to the salon. A new owner without an Auth identity should first verify via **Get my card** and then use Owner login. Sign-in alone never creates a new Auth user. Only invite known, controlled owner addresses. The platform and owner dashboards require trusted database grants.

## References

[Supabase email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Default and custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
