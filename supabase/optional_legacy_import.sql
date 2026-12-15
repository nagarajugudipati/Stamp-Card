-- OPTIONAL. This file does nothing with its default empty batch.
-- Never paste an unreviewed browser export. See LOCAL_MIGRATION.md.
-- Use SQL Editor for project vewjbykpeutrjigkhxvo only.
-- One verified, already registered member per execution. Simple paid histories only.
-- First run leaves the database unchanged. Inspect the results before a signed-off COMMIT.
begin;
set local search_path=pg_catalog,stamp,pg_temp;
do $review$
declare
  reviewed boolean := false;
  salon uuid := null;
  member_id uuid := null;
  verified_user uuid := null;
  receipts jsonb := '[]'::jsonb;
  receipt record;
  cfg stamp.loyalty_rules;
  svc stamp.services;
begin
 if not reviewed or jsonb_array_length(receipts)=0 then
   raise notice 'No approved records. Nothing imported.';
   return;
 end if;
 perform from stamp.businesses where id=salon and active for update;
 if not found then raise exception 'Unknown or inactive salon'; end if;
 perform from stamp.customer_memberships c join auth.users a on a.id=c.account
   where c.id=member_id and c.account=verified_user and c.shop=salon
   and lower(trim(a.email))=c.email and a.email_confirmed_at is not null
   and c.code<>'SAL001' and c.ref<>'STAMP-A7K29';
 if not found then raise exception 'Verified identity and membership must match'; end if;
 if exists(select from stamp.transactions where member=member_id)
 or exists(select from stamp.badge_ledger where member=member_id)
 or exists(select from stamp.rewards where member=member_id)
 or exists(select from stamp.referrals where member=member_id or guest=member_id)
 then raise exception 'Account already has history. Reconcile manually to prevent double counts.'; end if;
 select * into strict cfg from stamp.loyalty_rules where shop=salon;
 if cfg.days is not null or cfg.milestone is not null then raise exception 'Review historical expiry and milestones manually';end if;
 for receipt in select * from jsonb_to_recordset(receipts)
   as source(receipt_id uuid, service_id uuid, paid_at timestamptz, amount numeric, evidence text, approved boolean)
   order by paid_at, receipt_id loop
   if receipt.approved is not true or receipt.receipt_id is null or receipt.paid_at is null
   or receipt.paid_at>now() or receipt.amount is null or receipt.amount<=0 or receipt.amount<>round(receipt.amount,2)
   or coalesce(trim(receipt.evidence),'')='' or receipt.evidence ~* '(demo|test|sample|mock|fictional)'
   then raise exception 'Only independently approved, documented receipts are accepted';end if;
   select * into strict svc from stamp.services where shop=salon and id=receipt.service_id;
   insert into stamp.transactions(id,shop,member,service,label,amount,eligible,status,created_at)
    values(receipt.receipt_id,salon,member_id,svc.id,svc.name,receipt.amount,
    svc.eligible and receipt.amount>=cfg.minimum,'collected',receipt.paid_at);
   if svc.eligible and receipt.amount>=cfg.minimum then
     insert into stamp.badge_ledger(member,payment,kind,delta,created_at)
       values(member_id,receipt.receipt_id,'visit',1,receipt.paid_at);
     perform stamp.unlock(member_id);
   end if;
   insert into stamp.audit_logs(shop,action,target) values(salon,'Reviewed receipt import',receipt.receipt_id::text);
 end loop;
end $review$;
select shop,count(*) as receipts,sum(amount) as recorded_sales from stamp.transactions where status<>'reversed' group by shop;
select member,count(*) as live_balance from stamp.live group by member;
rollback;
