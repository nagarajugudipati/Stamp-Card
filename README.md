# StampUp

Every Visit Counts. Mobile-first salon membership, QR visits, referral credit and owner-confirmed rewards. The app records amounts that owners confirm. It does not process card payments, settle refunds or collect subscription fees.

## Email authentication

Follow [the manual database checklist](supabase/SETUP.md) for the existing StampUp project. See [email delivery settings](EMAIL_SETUP.md) only if you need to review the existing OTP provider. Use Node 24 or newer. Run npm ci and create .env.local from .env.example with the project's publishable key. Keep the expiration at 600 seconds to match the template and Auth provider. Keep privileged credentials out of Vite.

Start npm run dev and open http://127.0.0.1:5173/. Choose Get my card for registration or Log in for an existing account. All builds use Supabase email verification. Supabase persists sessions and refreshes access tokens. Sign out on shared devices.

## Architecture

- src/auth.ts configures the SDK. src/EmailLogin.tsx handles email codes. src/main.tsx restores sessions and loads authorized dashboards.
- src/Dashboard.tsx, src/shared.tsx and src/Analytics.tsx implement the card, QR and salon workflows.
- [Database diagram](DATABASE.md) and supabase/migrations contain the schema and protected API. Run [the complete setup](supabase/stampup_complete_setup.sql) in the SQL Editor, then [verify](supabase/verify_database.sql). No deployment applies SQL.
- public contains PWA assets and the [salon photo](https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=1600&q=85).

## Verification

Run npm test for database tests. Run npm run test:browser with Edge installed. The browser suite starts its own local Vite server. Set CAMERA=1 for a simulated camera. Tests intercept Auth requests, generate random verification challenges in memory and use a migrated PGlite fixture. They do not send email.

Run npm run build and node tests/production.mjs for the root build. Run npm run build -- --base=/Stamp-Card/ then node tests/pages.mjs for GitHub Pages. The workflow publishes from main using the existing public client key. [Release checklist](RELEASE.md)
