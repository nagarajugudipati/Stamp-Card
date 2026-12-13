-- Apply once after 002. Historical contact-only rows remain unlinked.
alter table stamp.profiles add column email text;
alter table stamp.customer_memberships
 alter column phone drop not null,
 drop constraint customer_memberships_shop_phone_key,
 add column email text check(email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
 add unique(shop,email);
alter table stamp.business_members
 alter column phone drop not null,
 add column email text check(email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
 add column account uuid references stamp.profiles(id),
 add unique(shop,email), add unique(shop,account);
update stamp.profiles p set email=lower(trim(a.email)) from auth.users a
 where a.id=p.id and a.email_confirmed_at is not null;
update stamp.customer_memberships m set email=p.email from stamp.profiles p where p.id=m.account;
-- Legacy records can keep NULL email. All future inserts require it.
create function stamp.require_email() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if nullif(trim(new.email),'') is null then raise exception 'Email is required';end if;
 return new;
end$$;
create trigger member_email before insert on stamp.customer_memberships for each row execute function stamp.require_email();
create trigger owner_email before insert on stamp.business_members for each row execute function stamp.require_email();
create trigger profile_email before insert on stamp.profiles for each row execute function stamp.require_email();
create index owner_by_email on stamp.business_members(email);
create index member_by_email on stamp.customer_memberships(email);
create or replace function public.stampup(p jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,stamp,pg_temp as $$
declare
u uuid:=auth.uid(); verified text; contact text := nullif(regexp_replace(coalesce(p->>'phone',''),'[+ ()-]','','g'),''); a text:=p->>'action'; b uuid:=(p->>'shop')::uuid; m uuid:=(p->>'member')::uuid; x uuid:=(p->>'id')::uuid;
boss boolean; root boolean; me uuid; f uuid; z uuid; n int; r loyalty_rules; s services; t transactions; w rewards; v record;
begin
if u is null or length(p::text)>8000 then raise exception 'Authentication or input error';end if;
select lower(trim(email)) into verified from auth.users where id=u and email_confirmed_at is not null;
if verified is null or verified !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'Verify email first';end if;
insert into profiles(id,email) values(u,verified) on conflict(id) do update set email=excluded.email where profiles.email is distinct from excluded.email;
-- Bind approved invitations once. Never infer roles from contact numbers or metadata.
update business_members set account=u where approved and account is null and email=verified;
update customer_memberships set account=u where account is null and email=verified;
update customer_memberships set email=verified where account=u and email is distinct from verified;
select admin into root from profiles where id=u for update;
if a='shops' then return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'owner',exists(select from business_members where shop=id_business and account=u and approved),'admin',root)) from (select *,id id_business from businesses where active) h),'[]')||jsonb_build_array(jsonb_build_object('admin',root)); end if;
if (select count(*) from audit_logs where actor=u and created_at>now()-interval '1 minute')>=60 then raise exception 'Please wait a minute';end if;
if b is not null then perform from businesses where id=b for update; if not found then raise exception 'Unknown salon';end if;end if;
if a='claim' and not exists(select from transaction_qr_tokens q join transactions tx on tx.id=q.payment join customer_memberships cm on cm.id=tx.member where q.id=x and q.expires>clock_timestamp() and q.used is null and tx.shop=b and cm.account=u and tx.status='paid') then
insert into audit_logs(shop,actor,action) values(b,u,'rejected claim');
return jsonb_build_object('error','Expired, already collected or wrong customer');end if;
if a<>'read' then insert into audit_logs(shop,actor,action,target) values(b,u,a,coalesce(x,m)::text);end if;
if root and p->>'role'='admin' then
case a
when 'create' then
insert into businesses(name) values(p->>'name') returning id into b;
insert into loyalty_rules(shop) values(b);
insert into services(shop,name,price) values(b,'Haircut',200);
insert into business_members(shop,email) values(b,lower(trim(p->>'email')));
when 'approve' then update business_members set approved=not approved where id=x;
when 'toggle' then update businesses set active=not active where id=b;
when 'plan' then insert into subscription_plans(name,price) values(p->>'name',(p->>'price')::numeric) on conflict(name) do update set price=excluded.price;
when 'assign' then insert into subscriptions(shop,plan) values(b,x) on conflict(shop) do update set plan=x;
when 'read' then null;
else raise exception 'Invalid command';end case;
return jsonb_build_object('shops',(select jsonb_agg(h) from (select d.*,(select count(*) from customer_memberships where shop=d.id) customers,(select count(*) from transactions where shop=d.id) payments,(select plan from subscriptions where shop=d.id) plan from businesses d) h),'owners',(select jsonb_agg(o) from business_members o),'plans',(select jsonb_agg(o) from subscription_plans o));
end if;
if not exists(select from businesses where id=b and active) then raise exception 'Salon unavailable';end if;
boss:=exists(select from business_members where shop=b and account=u and approved) and coalesce(p->>'role','')='owner';
select id into me from customer_memberships where shop=b and account=u;
if p->>'role' is distinct from 'customer' and not boss then raise exception 'Access denied';end if;
if a='register' then
if me is not null or boss then raise exception 'Already registered or invalid role';end if;
if nullif(p->>'ref','') is not null then
select id into f from customer_memberships where shop=b and ref=upper(trim(p->>'ref'));
if f is null then raise exception 'Invalid referral';end if;end if;
insert into customer_memberships(shop,email,phone,name,dob,account) values(b,verified,contact,p->>'name',nullif(p->>'dob','')::date,u) returning id into me;
if f is not null then insert into referrals(member,guest) values(f,me);end if;
return to_jsonb(me);
end if;
if not boss then
if me is null then if a='read' then return '{"register":true}';end if;raise exception 'Join first';end if;
m:=me;

if not exists(select from customer_memberships where id=m and account=u) then raise exception 'Contact support';end if;
elsif m is not null and not exists(select from customer_memberships where id=m and shop=b) then raise exception 'Invalid member';end if;
select * into strict r from loyalty_rules where shop=b;
if a='read' then
return jsonb_build_object(
'salon',(select to_jsonb(d) from businesses d where id=b),'rules',r,
'members',(select jsonb_agg(h order by created_at desc) from (select c.*,
(select count(*) from live where member=c.id) badges,
(select min(expires) from live where member=c.id and reward is null) expiry,
(select count(*) from badge_ledger where member=c.id and kind='referral' and not exists(select from badge_ledger d where d.source=badge_ledger.id and d.kind='reverse')) bonuses,
(select details from customer_preferences where member=c.id) preferences
from customer_memberships c where shop=b and (boss or id=m)) h),
'services',(select jsonb_agg(o) from services o where shop=b),
'staff',(select jsonb_agg(o) from employees o where shop=b and boss),
'sales',(select jsonb_agg(o order by created_at desc) from transactions o where shop=b and (boss or member=m)),
'rewards',(select jsonb_agg(o order by o.created_at desc) from rewards o join customer_memberships c on c.id=o.member where c.shop=b and (boss or member=m)),
'refs',(select jsonb_agg(to_jsonb(o)-'guest') from referrals o join customer_memberships c on c.id=o.member where c.shop=b and (boss or member=m)),
'notes',(select jsonb_agg(o order by created_at desc) from notifications o where member=m and not boss),
'logs',(select jsonb_agg(o order by created_at desc) from (select * from audit_logs where shop=b and boss order by created_at desc limit 200)o));
end if;
if not boss and a='profile' then
update customer_memberships set phone=case when p ? 'phone' then contact else phone end,marketing=(p->>'marketing')::boolean,alerts=(p->>'alerts')::boolean,name=p->>'name',dob=nullif(p->>'dob','')::date where id=m;
if p->>'clear'='true' then delete from customer_preferences where member=m;end if;return 'true';
end if;
if a='claim' or (boss and a='direct') then
if a='claim' then
select payment into z from transaction_qr_tokens where id=x and expires>clock_timestamp() and used is null;
else z:=x;end if;
update transactions set status='collected' where id=z and member=m and shop=b and status='paid' returning * into t;
if not found then raise exception 'Expired, already collected or wrong customer';end if;
update transaction_qr_tokens set used=now() where payment=z;
if t.eligible then
perform earn(m,z,1,'visit');
select member into f from referrals where guest=m and payment is null;
if f is not null then
select least(r.bonus,greatest(0,r.cap-coalesce(sum(bonus),0))) into n from referrals where member=f and updated_at>coalesce((select max(updated_at) from rewards where member=f and state='redeemed' and not extra),'-infinity');
update referrals set payment=z,bonus=n where guest=m;
perform earn(f,z,n,'referral');
end if;end if;
return to_jsonb(t.eligible);
end if;
if not boss then raise exception 'Access denied';end if;
case a
when 'invite' then
insert into customer_memberships(shop,name,email,phone) values(b,p->>'name',lower(trim(p->>'email')),contact);
when 'brand' then update businesses set name=p->>'name',logo=p->>'logo',phone=p->>'phone',address=p->>'address' where id=b;
when 'service' then insert into services(shop,name,price,eligible,active) values(b,p->>'name',(p->>'price')::numeric,(p->>'eligible')::boolean,(p->>'active')::boolean) on conflict(shop,name) do update set price=excluded.price,eligible=excluded.eligible,active=excluded.active;
when 'employee' then insert into employees(shop,name) values(b,p->>'name');
when 'remove' then delete from employees where shop=b and id=x;
when 'preferences' then insert into customer_preferences(member,details) values(m,p->'details') on conflict(member) do update set details=excluded.details;
when 'rules' then update loyalty_rules set goal=(p->>'goal')::int,minimum=(p->>'minimum')::numeric,bonus=(p->>'bonus')::int,cap=(p->>'cap')::int,days=nullif(p->>'days','')::int,prize=p->>'prize',cost=(p->>'cost')::numeric,milestone=nullif(p->>'milestone','')::int,perk=p->>'perk' where shop=b;
for f in select id from customer_memberships where shop=b loop perform unlock(f);end loop;
when 'pay' then
select * into strict s from services where shop=b and id=(p->>'service')::uuid and active;
insert into transactions(id,shop,member,service,label,amount,eligible) values(x,b,m,s.id,s.name,(p->>'amount')::numeric,s.eligible and (p->>'amount')::numeric>=r.minimum);
when 'token' then
if not exists(select from transactions where id=x and shop=b and member=m and status='paid') then raise exception 'Payment unavailable';end if;
insert into transaction_qr_tokens(payment,expires) values(x,clock_timestamp()+interval '60 seconds') on conflict(payment) do update set id=gen_random_uuid(),expires=excluded.expires returning id into z;
return to_jsonb(z);
when 'redeem' then
update rewards set state='redeemed' where member=m and id=x and state='available' returning * into w;
if not found then raise exception 'Reward unavailable';end if;
insert into reward_redemptions(member,reward,operator) values(m,x,u);
insert into badge_ledger(member,kind,delta,source,reward) select m,'consume',-1,id,x from live where reward=x;
get diagnostics n=row_count;
if n<>w.goal then raise exception 'Balance mismatch';end if;
insert into notifications(member,message) values(m,'Redeemed free '||w.prize);
when 'reverse' then
if coalesce(trim(p->>'reason'),'')='' then raise exception 'Reason required';end if;
update transactions set status='reversed',reason=p->>'reason' where id=x and member=m and shop=b and status<>'reversed';
if not found then raise exception 'Cannot reverse';end if;
if exists(select from rewards rw join badge_ledger l on l.member=rw.member where l.payment=x and rw.extra and rw.created_at>=l.created_at and rw.state='redeemed') then raise exception 'Milestone spent. Manual review required';end if;
if exists(select from badge_ledger l join badge_ledger d on d.source=l.id where l.payment=x) then raise exception 'Already spent. Manual review required';end if;
for v in select distinct reward from badge_ledger where payment=x and reward is not null loop
update rewards set state='revoked' where id=v.reward;
update badge_ledger set reward=null where reward=v.reward;
end loop;
insert into badge_ledger(member,kind,delta,source,payment) select member,'reverse',-1,id,x from badge_ledger where payment=x and delta=1;
update referrals set payment=null,bonus=0 where payment=x returning member into f;
update rewards rw set state='revoked',cycle=null where rw.member in (m,f) and rw.extra and rw.state='available' and exists(select from badge_ledger l where l.payment=x and l.member=rw.member and l.created_at<=rw.created_at);
perform unlock(m);
if f is not null then perform unlock(f);end if;
else raise exception 'Invalid operation';end case;
return 'true';
end$$;
revoke all on function public.stampup(jsonb) from public;
grant execute on function public.stampup(jsonb) to authenticated;
