// Compose a single SQL Editor script without replaying the obsolete phone RPC.
import { readFileSync, writeFileSync } from "node:fs";
const read = (name) =>
  readFileSync(
    new URL("./migrations/" + name + ".sql", import.meta.url),
    "utf8",
  )
    .replaceAll("\r", "")
    .trim();
const base = read("001_stampup");
const tables = [...base.matchAll(/^create table (\w+)/gm)]
  .map((m) => "'" + m[1] + "'")
  .join(",");
const schema = base
  .replace("create schema stamp", "create schema if not exists stamp")
  .replace(
    "set search_path=stamp,public",
    "set local search_path=stamp,pg_catalog,pg_temp",
  )
  .replaceAll("create table ", "create table if not exists ")
  .replaceAll("create index ", "create index if not exists ")
  .replaceAll("create unique index ", "create unique index if not exists ")
  .replaceAll("create function ", "create or replace function ")
  .replace("create view live", "create or replace view live")
  .replace(
    "for t in select tablename from pg_tables where schemaname='stamp' loop",
    "foreach t in array array[" + tables + "] loop",
  )
  .replace("add created_at", "add column if not exists created_at")
  .replace("add updated_at", "add column if not exists updated_at")
  .replaceAll("create trigger ", "create or replace trigger ");
const email = read("003_email_identity");
const upgrade = email.slice(
  email.indexOf("alter table"),
  email.indexOf("-- Legacy records"),
);
const triggers = email
  .slice(
    email.indexOf("-- Legacy records"),
    email.indexOf("create or replace function public.stampup"),
  )
  .replaceAll("create function ", "create or replace function ")
  .replaceAll("create trigger ", "create or replace trigger ")
  .replaceAll("create index ", "create index if not exists ");
const output = `-- StampUp | vewjbykpeutrjigkhxvo | Supabase SQL Editor
-- Generated with node supabase/build_setup.mjs. Use this file OR the incremental migrations.
-- Atomic, repeatable setup. Existing shops, rules, IDs and ledger entries are retained.
begin;
select pg_advisory_xact_lock(hashtext('stampup.install'));
${schema}

-- Upgrade the pre-email schema only once. Never match accounts by contact number.
do $upgrade$
begin
if not exists(select from information_schema.columns where table_schema='stamp' and table_name='profiles' and column_name='email') then
${upgrade}
end if;
end $upgrade$;
${triggers}
${read("004_dashboard_sync")}
commit;
`;
writeFileSync(new URL("./stampup_complete_setup.sql", import.meta.url), output);
