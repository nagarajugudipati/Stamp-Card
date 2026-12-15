-- Read-only. Run in the StampUp project SQL Editor as database owner.
-- Select a statement to see details. The last statement is a summary.
-- No OTP values, QR secrets, customer names or contact details are returned.
with required(name) as (values ('profiles'),('businesses'),('business_members'),('employees'),
 ('customer_memberships'),('services'),('transactions'),('badge_ledger'),('rewards'),
 ('reward_redemptions'),('referrals'),('transaction_qr_tokens'),('loyalty_rules'),
 ('notifications'),('customer_preferences'),('audit_logs'),('subscription_plans'),('subscriptions'))
select name, p.tablename is not null as installed, p.rowsecurity as rls_enabled
from required left join pg_tables p on p.schemaname='stamp' and p.tablename=name order by name;

select id as auth_uuid, email is not null as has_email,created_at,admin
from stamp.profiles order by created_at desc limit 100;

select b.id,b.name,b.active,r.goal,r.minimum,r.prize,r.bonus,
 (select count(*) from stamp.business_members bm where bm.shop=b.id and bm.approved) approved_owners
from stamp.businesses b left join stamp.loyalty_rules r on r.shop=b.id;

select m.shop,m.id as membership_id,m.code,m.account as auth_uuid,
 m.account is not null as linked,m.created_at,
 (select count(*) from stamp.live l where l.member=m.id) badge_balance,
 (select count(*) from stamp.live l where l.member=m.id and l.kind='referral') live_bonus_badges,
 (select count(*) from stamp.rewards r where r.member=m.id and r.state='available') available_rewards
from stamp.customer_memberships m order by m.created_at desc limit 100;

select shop,id,member,label,amount,status,eligible,created_at
from stamp.transactions order by created_at desc limit 100;

select shop,count(*) filter(where status<>'reversed') paid_visits,
 coalesce(sum(amount) filter(where status<>'reversed'),0) recorded_revenue
from stamp.transactions group by shop;

select member,kind,delta,payment,reward,expires,created_at
from stamp.badge_ledger order by created_at desc limit 100;

select member,guest,payment,bonus,case when payment is null then 'pending' else 'successful' end as status,created_at
from stamp.referrals order by created_at desc limit 100;

select r.member,r.prize,r.goal,r.state,r.created_at,d.created_at redeemed_at
from stamp.rewards r left join stamp.reward_redemptions d on d.reward=r.id
order by r.created_at desc limit 100;

-- Expected zero rows. Every collected eligible payment has exactly one visit credit.
select t.id,count(l.id) credits from stamp.transactions t
left join stamp.badge_ledger l on l.payment=t.id and l.kind='visit'
where t.status='collected' and t.eligible group by t.id having count(l.id)<>1;

select (select count(*) from pg_tables where schemaname='stamp') as private_tables,
 (select count(*) from pg_tables where schemaname='stamp' and rowsecurity) as protected_tables,
 (select count(*) from stamp.profiles) as profiles,
 (select count(distinct account) from stamp.customer_memberships) as registered_customers,
 (select count(*) from stamp.customer_memberships) as memberships,
 (select count(*) from stamp.transactions) as transactions,
 (select count(*) from stamp.live) as live_badges,
 (select count(*) from stamp.referrals) as referrals,
 (select count(*) from stamp.rewards) as rewards,
 (select count(*) from stamp.reward_redemptions) as redemptions,
 has_function_privilege('authenticated','public.stampup(jsonb)','EXECUTE') as signed_in_rpc,
 not has_function_privilege('anon','public.stampup(jsonb)','EXECUTE') as anonymous_blocked,
 exists(select from pg_tables where schemaname='public' and tablename='stampup_changes' and rowsecurity) as sync_table_secured,
 exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='stampup_changes') as realtime_published;
