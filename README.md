# StampUp

Every Visit Counts. Mobile-first salon membership, QR visits, referral credit and owner-confirmed rewards. The app records amounts that owners confirm. It does not process card payments, settle refunds or collect subscription fees.

## Run locally

Use Node 24 LTS or newer with npm. This workspace was tested on Windows with Node 26 and Edge.

~~~sh
npm ci
npm run dev
~~~

Open http://127.0.0.1:5173 and choose **Try demo**. No credentials, separate database server or SMS subscription needed. Use the loopback address on this computer. Development requests stay on this machine. The local demo deliberately accepts fictional identities without proof, so never expose the dev server to a network or enter real customer information.

Vite's development middleware runs PostgreSQL via PGlite in .stamp-demo with a simulated auth.users table and auth.uid(). The SQL business logic is shared with production. The browser stores the selected demo identity per tab. Stop Vite and rename .stamp-demo to keep a backup and start fresh. Use only one dev server on that directory at a time.

### Walkthrough

1. Open **Customer** to see Nagaraju, SAL001, at Royal Hair Salon with three badges. Select Refer and copy the referral link or use STAMP-A7K29.
2. Select **Demo → Register new customer**, enter a fictional number with country code, then a name and the referral code. Remember the number for subsequent logins.
3. Choose **Demo → Salon owner**, select the new member, and confirm a ₹200 haircut. Copy the payment code. Switch back via **Demo → Register new customer** and enter the same number. Existing members sign in immediately. Choose Scan QR and paste the code within 60 seconds. If it expires, generate a new QR from the original payment. Two tabs also work. Refresh the dashboard to fetch changes from another tab.
4. Switch to Customer. Nagaraju now has four badges. Record a payment for SAL001 as owner. Choose Collect directly in visit history to use the owner fallback. Redeem free Haircut. Five badges are consumed. Extra badges carry forward.
5. Check Analytics, then try the platform admin. Register a second shop with a different fictional owner phone, approve it and sign in through Owner login with that number. Reopen the landing page using the logo.
6. A salon registration link selects the business. In a single-shop demo the membership defaults to the sample salon. The QR on the public landing illustration is a sample. Only an authenticated card identifies a member.

## Project map

- src/main.tsx handles routing, OTP, session selection and RPC calls. src/Landing.tsx and src/shared.tsx contain the public site, card, camera and forms.
- src/Dashboard.tsx contains customer, owner and platform workflows. src/Analytics.tsx loads charts on demand.
- supabase/migrations/001_stampup.sql defines tables, constraints and ledger functions. 002_rpc.sql defines the authenticated public API.
- demo.mjs provides the loopback-only database adapter and seed data. public holds install icons, manifest, service worker and the [salon photo](https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=1600&q=85).
- [Database diagram and transaction semantics](DATABASE.md). [Security and release checklist](RELEASE.md).

## Separate Supabase installation

1. Create a **new, isolated StampUp project**. Confirm the project reference before running SQL. Do not use an existing project. No project is linked in this repository.
2. In that project's SQL editor run 001_stampup.sql once and then 002_rpc.sql as the database owner. Keep stamp private and expose public through the Data API. Leave all RLS settings enabled. No service-role secret is required by this app.
3. Follow [Supabase phone login](https://supabase.com/docs/guides/auth/phone-login). Enable Phone in Auth providers, configure an SMS provider such as Twilio with its account SID, auth token and messaging service details in the provider settings. Configure sender approval and template requirements for the destination market, including India DLT where applicable. Start with provider test numbers. Review OTP expiry, limits, allowed origins, and abuse monitoring before enabling real traffic.
4. Copy .env.example to .env.local. Set VITE_DEMO=false, VITE_SUPABASE_URL to the new project's API URL and VITE_SUPABASE_PUBLISHABLE_KEY to its publishable key. Restart Vite. Production always requires Supabase. Only public values belong in VITE_* variables.
5. Verify your admin phone using the platform login. The first attempt will deny admin access but should create the authenticated identity. Check the verified UUID in Auth, then in the isolated SQL editor run the following with that exact UUID substituted. Never grant this from the client.

~~~sql
insert into stamp.profiles(id,admin)
select id,true from auth.users
where id='REPLACE_WITH_VERIFIED_UUID'::uuid and phone_confirmed_at is not null
on conflict(id) do update set admin=true;
~~~

6. Log in again as platform admin. Register the salon and approve the owner's verified mobile number. Sign in as owner to configure branding, prices, employee list and rules. Review defaults before enrolling customers. Download the registration QR from Settings on the final HTTPS origin. The shop UUID is permanent. A domain change requires a redirect or reprinting.
7. Returning customers sign in with the same mobile OTP for access recovery. Lost phone numbers require manual identity review. Supabase client session persistence and token refresh are used. Log out on shared devices.

SMS delivery is an external expense. Estimate monthly spend as billable SMS segments including retries times the destination rate, plus applicable sender, carrier, verification, registration and tax fees. Check [Twilio's India pricing](https://www.twilio.com/en-us/sms/pricing/in) and [Supabase usage tiers](https://supabase.com/pricing) before enabling. Vercel and optional WhatsApp usage may also incur charges. No outbound marketing runs by default. The WhatsApp and SMS referral buttons open the customer's own share composer.

## Vercel and PWA

After permission to publish, import the repository as a Vite project using [Vercel's Vite guide](https://vercel.com/docs/frameworks/frontend/vite). Use npm ci, npm run build, output dist. Set both public Supabase values for production and VITE_DEMO=false. Keep preview environments isolated. Add the final HTTPS origin to Auth site settings. vercel.json supplies history rewrites and browser security headers. Update connect-src if using a custom Supabase domain.

On HTTPS open the browser's Install option or Safari's Share → Add to Home Screen. The production service worker caches static assets and an offline explanation. Membership checks, all claims, sign-in and payments require a live connection. Saved PNGs cannot authorize a reward.

## Verification

~~~sh
npm test
npm run build
node tests/production.mjs
npm run test:browser
~~~

Browser tests use installed Edge by default. The browser suite needs the local demo running on port 5173 and the original sample member. The journey uses an isolated in-memory database behind intercepted RPC requests. In PowerShell set $env:CAMERA='1' before running node tests/journey.mjs to feed the displayed QR through a simulated camera. The production check starts a temporary local preview on 4191. No tests require live SMS. See RELEASE.md for what remains unverified.

## GitHub Pages

[StampUp on GitHub Pages](https://nagarajugudipati.github.io/Stamp-Card/) builds from main through .github/workflows/pages.yml. Pushes run the database tests, build with the repository base path and publish only dist. Store VITE_SUPABASE_PUBLISHABLE_KEY in the repository Actions secrets. This public client key is included in browser code. Never substitute a secret or service role key. The URL is configured in .env.production. Add the Pages URL to the Supabase Auth settings and configure phone authentication before onboarding. GitHub Pages does not apply vercel.json headers.
