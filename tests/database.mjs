import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
export const admin = "admin@example.test",
  owner = "owner@example.test",
  customer = "member@example.test";
const migration = (file) =>
  readFileSync("supabase/migrations/" + file + ".sql", "utf8");
export async function database(sync = true) {
  const db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(),phone text unique,phone_confirmed_at timestamptz,email text unique,email_confirmed_at timestamptz default now());
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;` +
      migration("001_stampup") +
      migration("002_rpc"),
  );
  async function call(email, p) {
    const result = await db.transaction(async (tx) => {
      const {
        rows: [{ id }],
      } = await tx.query(
        "insert into auth.users(email) values ($1) on conflict(email) do update set email=excluded.email returning id",
        [email],
      );
      await tx.query("select set_config('app.uid',$1,true)", [id]);
      return (
        await tx.query("select public.stampup($1::jsonb) result", [
          JSON.stringify(p),
        ])
      ).rows[0].result;
    });
    if (result?.error) throw Error(result.error);
    return result;
  }
  // Populate pre-migration history using the original schema, then upgrade in place.
  await db.query(
    "insert into auth.users(email,phone,phone_confirmed_at) values ($1,'919000000001',now()),($2,'919000000002',now()),($3,'919000000003',now())",
    [admin, owner, customer],
  );
  await call(admin, { action: "shops" });
  await db.exec("update stamp.profiles set admin=true");
  const data = await call(admin, {
    action: "create",
    role: "admin",
    name: "Royal Hair Salon",
    phone: "919000000002",
  });
  const shop = data.shops[0].id;
  await call(admin, {
    action: "approve",
    role: "admin",
    id: data.owners[0].id,
  });
  const member = await call(customer, {
    shop,
    action: "register",
    role: "customer",
    name: "Nagaraju",
  });
  await db.exec(
    "update stamp.customer_memberships set code='SAL001', ref='STAMP-A7K29'",
  );
  const base = { role: "owner", shop, member };
  const service = (await call(owner, { ...base, action: "read" })).services[0]
    .id;
  for (let i = 0; i < 3; i++) {
    const id = crypto.randomUUID();
    await call(owner, { ...base, id, action: "pay", service, amount: 200 });
    await call(owner, { ...base, id, action: "direct" });
  }
  await db.query(
    "insert into stamp.rewards(member,prize,goal,state) values ($1,'Legacy trim',5,'redeemed')",
    [member],
  );
  await db.exec(migration("003_email_identity"));
  // Pre-existing owner must be linked by an administrator after verification.
  await db.query(
    "update stamp.business_members set account=(select id from auth.users where email=$1),email=$1",
    [owner],
  );
  if (sync) await db.exec(migration("004_dashboard_sync"));
  const migrated = await call(customer, {
    shop,
    action: "read",
    role: "customer",
  });
  if (
    migrated.members[0].id !== member ||
    migrated.members[0].badges !== 3 ||
    migrated.sales.length !== 3 ||
    migrated.rewards[0].prize !== "Legacy trim"
  )
    throw Error("Legacy history not preserved");

  return { call, db };
}
