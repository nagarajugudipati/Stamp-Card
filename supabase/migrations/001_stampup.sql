create schema stamp;
revoke all on schema stamp from public;
set search_path=stamp,public;
create table profiles(id uuid primary key references auth.users, admin boolean default false);
create table businesses(id uuid primary key default gen_random_uuid(), name text check(length(trim(name)) between 2 and 80) not null, active boolean default true,logo text,phone text,address text);
create table business_members(id uuid primary key default gen_random_uuid(),shop uuid references businesses not null,phone text not null check(phone ~ '^[1-9][0-9]{7,14}$'),approved boolean default false,unique(shop,phone));
create table subscription_plans(id uuid primary key default gen_random_uuid(), name text unique not null,price numeric(10,2) check(price>=0));
create table subscriptions(id uuid primary key default gen_random_uuid(),shop uuid unique references businesses,plan uuid references subscription_plans);
create table services(id uuid primary key default gen_random_uuid(),shop uuid references businesses not null,name text not null,price numeric(10,2) not null check(price>0),eligible boolean not null default true,active boolean default true,unique(shop,name));
create table employees(id uuid primary key default gen_random_uuid(),shop uuid references businesses,name text not null,unique(shop,name));
create table loyalty_rules(id uuid primary key default gen_random_uuid(),shop uuid unique references businesses,goal int not null default 5 check(goal between 1 and 30),minimum numeric not null default 1 check(minimum>=0),bonus int not null default 1 check(bonus between 0 and 10),cap int not null default 10 check(cap between 0 and 100),days int check(days between 1 and 3650),prize text not null default 'Haircut',cost numeric default 200 check(cost>=0),milestone int check(milestone>0),perk text);
create table customer_memberships(id uuid primary key default gen_random_uuid(),shop uuid not null references businesses,account uuid references profiles,phone text not null check(phone ~ '^[1-9][0-9]{7,14}$'),name text not null check(length(trim(name)) between 1 and 80),dob date check(dob<=current_date),code text default upper(left(gen_random_uuid()::text,8)),ref text unique default 'STAMP-'||upper(left(gen_random_uuid()::text,8)),marketing boolean default false,alerts boolean default true,unique(shop,phone),unique(shop,account),unique(shop,code));
create table customer_preferences(id uuid primary key default gen_random_uuid(),member uuid unique references customer_memberships,details jsonb);
create table transactions(id uuid primary key,shop uuid not null references businesses,member uuid not null references customer_memberships,service uuid not null references services,label text not null,amount numeric(10,2) not null check(amount>0),eligible boolean not null,status text default 'paid' check(status in ('paid','collected','reversed')),reason text);
create table transaction_qr_tokens(id uuid primary key default gen_random_uuid(),payment uuid unique references transactions,expires timestamptz not null,used timestamptz);
create table referrals(id uuid primary key default gen_random_uuid(),member uuid references customer_memberships,guest uuid unique references customer_memberships,payment uuid unique references transactions,bonus int default 0,check(member<>guest));
create table rewards(id uuid primary key default gen_random_uuid(),member uuid references customer_memberships,prize text,goal int,cost numeric,state text default 'available',extra boolean default false,cycle int,unique(member,cycle));
create table reward_redemptions(id uuid primary key default gen_random_uuid(),reward uuid unique references rewards,member uuid references customer_memberships,operator uuid references profiles);
create table badge_ledger(id uuid primary key default gen_random_uuid(),member uuid references customer_memberships not null,payment uuid references transactions,kind text,delta int check(delta in (-1,1)),source uuid unique references badge_ledger,reward uuid references rewards,expires timestamptz,check((delta=1)=(source is null)));
create unique index one_visit on badge_ledger(payment) where kind='visit';
create index ledger_member on badge_ledger(member);
create index visits on transactions(member,status);
create index sales on transactions(shop);
create index invitations on referrals(member);
create table notifications(id uuid primary key default gen_random_uuid(),member uuid references customer_memberships,message text);
create table audit_logs(id uuid primary key default gen_random_uuid(),shop uuid references businesses,actor uuid references profiles,action text,target text);
create index activity on audit_logs(actor);
create function touch() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end$$;
do $$declare t text;begin
for t in select tablename from pg_tables where schemaname='stamp' loop
execute format('alter table stamp.%I add created_at timestamptz default now(),add updated_at timestamptz default now(),enable row level security',t);
execute format('create trigger modified before update on stamp.%I for each row execute function stamp.touch()',t);
end loop;end$$;
-- Deny direct client access. Only the public RPC exposes scoped projections.
create view live as select l.* from badge_ledger l where delta=1 and (reward is not null or expires is null or expires>now()) and not exists(select from badge_ledger d where d.source=l.id);
create function unlock(m uuid) returns void language plpgsql as $$
declare r loyalty_rules; k uuid; n int;
begin
select a.* into strict r from loyalty_rules a join customer_memberships c on c.shop=a.shop where c.id=m;
loop
select count(*) into n from live where member=m and reward is null;
exit when n<r.goal;
insert into rewards(member,prize,goal,cost) values(m,r.prize,r.goal,r.cost) returning id into k;
update badge_ledger set reward=k where id in(select id from live where member=m and reward is null order by expires nulls last,created_at,id limit r.goal);
insert into notifications(member,message) values(m,'Unlocked a free '||r.prize||'!');
end loop;
if r.milestone is not null and r.perk<>'' and n>=r.milestone then
insert into rewards(member,prize,goal,cost,extra,cycle) select m,r.perk,0,0,true,count(*) from rewards where member=m and state='redeemed' and not extra on conflict do nothing;
end if;
end$$;
create function earn(m uuid,t uuid,q int,why text) returns void language plpgsql as $$
begin
insert into badge_ledger(member,payment,kind,delta,expires)
select m,t,why,1,now()+days*interval '1 day' from loyalty_rules,generate_series(1,q) where shop=(select shop from customer_memberships where id=m);
insert into notifications(member,message) values(m,case when why='visit' then 'Paid visit' else 'Successful referral' end||' · +'||q||' badges');
perform unlock(m);
end$$;
reset search_path;

