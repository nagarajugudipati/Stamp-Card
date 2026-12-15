import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { database, owner, customer } from "./database.mjs";
const setup = readFileSync("supabase/stampup_complete_setup.sql", "utf8");
const verify = readFileSync("supabase/verify_database.sql", "utf8");
async function summary(db) {
  return (await db.exec("begin read only;" + verify + "rollback;")).at(-2)
    .rows[0];
}
await test("complete SQL installs twice on empty schema, verification runs read only", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create publication supabase_realtime;create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql as $$ select null::uuid $$;",
    );
    await db.exec(setup);
    await db.exec(setup);
    const result = await summary(db);
    assert.equal(result.protected_tables, 18);
    assert.ok(result.realtime_published);
    assert.equal(result.transactions, 0);
    assert.equal(result.memberships, 0);
    assert.ok(
      result.sync_table_secured &&
        result.anonymous_blocked &&
        result.signed_in_rpc,
    );
  } finally {
    await db.close();
  }
});
await test("manual setup upgrades populated v003 and keeps identities, visits, badges, rewards and QR claims on rerun", async () => {
  const { db, call } = await database(false);
  try {
    const shop = (await call(customer, { action: "shops" }))[0].id;
    const c = (action = "read", p = {}) =>
      call(customer, { action, shop, role: "customer", ...p });
    const before = await c();
    await db.exec(setup);
    const member = before.members[0].id;
    const o = (action, p = {}) =>
      call(owner, { action, shop, role: "owner", member, ...p });
    const id = crypto.randomUUID();
    await o("pay", { id, service: before.services[0].id, amount: 200 });
    const token = await o("token", { id });
    await c("claim", { id: token });
    const after = await c();
    assert.equal(after.ledger.length, 4);
    assert.equal(after.members[0].id, member);
    assert.equal(after.rewards[0].id, before.rewards[0].id);
    assert.equal((await o("read")).sales.length, 4);
    const snapshot = await summary(db);
    await db.exec(setup);
    assert.deepEqual(await summary(db), snapshot);
    await assert.rejects(c("claim", { id: token }));
    assert.equal((await c()).members[0].badges, 4);
    const uid = after.members[0].account;
    await db.query("select set_config('app.uid',$1,false)", [uid]);
    await db.exec(
      "grant usage on schema auth to authenticated;set role authenticated",
    );
    const rows = (await db.query("select * from public.stampup_changes")).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].account, uid);
    await assert.rejects(
      db.exec("update public.stampup_changes set revision=0"),
    );
    await assert.rejects(db.exec("select * from stamp.transactions"));
  } finally {
    await db.close();
  }
});
await test("optional receipt import defaults to rollback and rejects duplicate histories", async () => {
  const { db, call } = await database();
  try {
    const migration = readFileSync(
      "supabase/optional_legacy_import.sql",
      "utf8",
    );
    const shop = (await call(owner, { action: "shops" }))[0].id;
    const profile = { action: "read", shop, role: "customer" };
    const email = "archive@example.test";
    await call(email, {
      ...profile,
      action: "register",
      name: "Archived member",
    });
    const before = await call(email, profile);
    const { id, account } = before.members[0];
    const receipts = Array.from({ length: 5 }, (_, i) => ({
      receipt_id: crypto.randomUUID(),
      service_id: before.services[0].id,
      paid_at: "2025-09-0" + (i + 1) + "T01:00:00Z",
      amount: 200,
      evidence: "document-" + i,
      approved: true,
    }));
    await db.exec(migration);
    const batch = migration
      .replace("reviewed boolean := false", "reviewed boolean := true")
      .replace("salon uuid := null", "salon uuid := '" + shop + "'")
      .replace("member_id uuid := null", "member_id uuid := '" + id + "'")
      .replace(
        "verified_user uuid := null",
        "verified_user uuid := '" + account + "'",
      )
      .replace("'[]'::jsonb", "'" + JSON.stringify(receipts) + "'::jsonb");
    await db.exec(batch);
    assert.equal((await call(email, profile)).sales, null);
    await db.exec(batch.replace("rollback;", "commit;"));
    const result = await call(email, profile);
    assert.equal(result.sales.length, 5);
    assert.equal(result.members[0].badges, 5);
    assert.equal(result.rewards.length, 1);
    await assert.rejects(db.exec(batch), /already has history/);
    await db.exec("rollback;");
  } finally {
    await db.close();
  }
});
