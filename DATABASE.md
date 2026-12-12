# Database and authorization

~~~mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : identifies
  PROFILES o|--o{ CUSTOMER_MEMBERSHIPS : claims
  BUSINESSES ||--o{ BUSINESS_MEMBERS : approves
  BUSINESSES ||--o{ CUSTOMER_MEMBERSHIPS : enrolls
  BUSINESSES ||--o{ EMPLOYEES : lists
  BUSINESSES ||--o{ SERVICES : prices
  BUSINESSES ||--|| LOYALTY_RULES : configures
  BUSINESSES ||--o| SUBSCRIPTIONS : selects
  SUBSCRIPTION_PLANS ||--o{ SUBSCRIPTIONS : defines
  BUSINESSES ||--o{ TRANSACTIONS : records
  CUSTOMER_MEMBERSHIPS ||--o| CUSTOMER_PREFERENCES : stores
  CUSTOMER_MEMBERSHIPS ||--o{ TRANSACTIONS : pays
  SERVICES ||--o{ TRANSACTIONS : supplies
  TRANSACTIONS ||--o| TRANSACTION_QR_TOKENS : authorizes
  CUSTOMER_MEMBERSHIPS ||--o{ REFERRALS : invites
  CUSTOMER_MEMBERSHIPS ||--o| REFERRALS : joins
  TRANSACTIONS o|--o| REFERRALS : converts
  TRANSACTIONS o|--o{ BADGE_LEDGER : credits
  CUSTOMER_MEMBERSHIPS ||--o{ BADGE_LEDGER : holds
  BADGE_LEDGER o|--o| BADGE_LEDGER : offsets
  CUSTOMER_MEMBERSHIPS ||--o{ REWARDS : unlocks
  REWARDS o|--o{ BADGE_LEDGER : reserves
  REWARDS ||--o| REWARD_REDEMPTIONS : consumes
  CUSTOMER_MEMBERSHIPS ||--o{ NOTIFICATIONS : receives
  BUSINESSES o|--o{ AUDIT_LOGS : scopes
  PROFILES ||--o{ AUDIT_LOGS : acts
~~~

## Trust boundaries

The private stamp schema uses RLS default-deny on every table. No direct client policies grant table access. The only application API is public.stampup(p jsonb), a security-definer function with a fixed search path and authenticated execute privilege. Its database owner needs access to auth.users and the private tables. Keep the schema out of the Data API exposed list. API roles must never own its objects.

The supplied role chooses a view. The function checks auth.uid(), verified phone, the approved business and phone pair for owners, or the admin flag on profiles. Owner approval follows the mobile number. Revoke access immediately when numbers change. Membership records created at the counter have no linked account until verified sign-in. Only one enrollment per business and phone is allowed. A platform view returns shop counts and ownership records. Customer views filter by membership. Owner views filter by shop, including customer details, audit history and payments.

## Lifecycle

- Shop QR encodes a registration URL. Membership QR encodes a random membership UUID. A short display code supports manual lookup. Neither awards a badge.
- An owner confirms a positive INR amount and service. The transaction snapshots eligibility and service name. Retries with the same UUID cannot insert a duplicate. QR regeneration changes the opaque token on the original payment. Distinct payment IDs represent independent counter confirmations.
- The claim and direct actions share the paid → collected conditional update. QR use also checks the intended membership, token and server deadline. An owner may bypass camera expiry by confirming collection directly. A service outside the rules still contributes revenue.
- The first eligible collected payment completes a pending referral. The unique guest, transaction association and registration-only creation prevent repeated credits. A cycle cap can reduce a bonus to zero. Pending payments never trigger referral credit.
- Each badge is a +1 ledger row. An available standard reward reserves the oldest expiring live credits and snapshots its price estimate, prize and goal. Reserved credits survive expiry and rule edits. Unreserved expiry uses the timestamp stored at issuance. The live view excludes expired and offset credits. The ledger retains issuance and expiration timestamps.
- Redemption writes a unique receipt and a −1 entry for each consumed credit. A unique source constraint prevents double consumption. Milestone perks are additional, once per cycle, based on the unreserved balance. Configure a threshold below the standard goal.
- A reversal records a reason, offsets unspent credits and re-evaluates rewards. Spent rewards block automatic reversal for manual review. Reversing a converting payment reopens the referral for the next eligible collection. Historical subsequent payments are not automatically replayed. Correct an amount by reversing and recording the replacement.
- Each RPC is one database transaction. A profile lock serializes the same actor. A business row lock serializes shop changes, including concurrent owner and customer requests. This coarse lock and full dashboard snapshots suit small salons. Load-test and paginate before scaling.
- The dashboard counts paid and collected sales, excludes reversals and uses browser-local calendar dates. Retention is members with at least two recorded paid services divided by all members. Charts bucket active dates. Weekly revenue starts Monday. Export contains payments in the selected period. Counters show recorded activity only.
