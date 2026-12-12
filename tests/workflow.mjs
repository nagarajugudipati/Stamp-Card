import test from "node:test";
import assert from "node:assert/strict";
import { database, admin, owner, customer } from "../demo.mjs";
const { call, db } = await database();
const shop = (await call(owner, { action: "shops" }))[0].id;
const run =
  (phone, role) =>
  (action = "read", data = {}) =>
    call(phone, { shop, role, action, ...data });
const o = run(owner, "owner"),
  c = run(customer, "customer"),
  g = run("919111111111", "customer");
const initial = await c(),
  member = initial.members[0].id,
  service = initial.services[0].id;
const pay = async (m = member) => {
  const data = { id: crypto.randomUUID(), member: m, service, amount: 200 };
  await o("pay", data);
  return data;
};
const amount = async () =>
  (await o()).sales
    .filter((t) => t.status !== "reversed")
    .reduce((n, t) => n + t.amount, 0);
let guest;
await test("registration and referral", async () => {
  guest = await g("register", { name: "Guest", ref: initial.members[0].ref });
  assert.equal((await c()).refs.length, 1);
});
await test("existing account cannot refer itself or register twice", async () => {
  for (const user of [c, g])
    await assert.rejects(
      user("register", { name: "Again", ref: initial.members[0].ref }),
    );
});
await test("unauthorized owner & foreign salon", async () => {
  await assert.rejects(run(customer, "owner")());
  const data = await run(admin, "admin")("create", {
    phone: "919111111112",
    name: "Other",
  });
  const other = data.shops.find((s) => s.id !== shop).id;
  await assert.rejects(o("read", { shop: other }));
  await assert.rejects(run("919111111112", "owner")("read", { shop: other }));
  await run(admin, "admin")("approve", {
    id: data.owners.find((i) => i.shop === other).id,
  });
  await assert.rejects(
    run("919111111112", "owner")("pay", {
      shop: other,
      member,
      service,
      id: crypto.randomUUID(),
      amount: 100,
    }),
  );
});
await test("expired, wrong member, concurrent and repeated claims", async () => {
  const t = await pay();
  const id = await o("token", t);
  await db.exec("update stamp.transaction_qr_tokens set expires=now()");
  await assert.rejects(c("claim", { id }));
  const token = await o("token", t);
  await assert.rejects(g("claim", { id: token }));
  const results = await Promise.allSettled(
    [1, 2].map(() => c("claim", { id: token })),
  );
  assert.equal(results.filter((i) => i.status === "fulfilled").length, 1);
  await assert.rejects(o("direct", t));
  assert.equal((await c()).members[0].badges, 4);
});
await test("one referral bonus, unlock at five, consume only five, revenue and reversal", async () => {
  await o("direct", await pay(guest));
  const reward = (await c()).rewards[0];
  assert.equal(reward.state, "available");
  await o("direct", await pay(guest));
  assert.equal((await c()).members[0].bonuses, 1);
  await o("direct", await pay());
  await o("redeem", { id: reward.id, member });
  await assert.rejects(o("redeem", { id: reward.id, member }));
  assert.equal((await c()).members[0].badges, 1);
  assert.equal(await amount(), 1400);
  const t = await pay();
  await o("direct", t);
  await o("reverse", { ...t, reason: "refund" });
  assert.equal(await amount(), 1400);
  assert.equal((await c()).members[0].badges, 1);
});
await test("RLS and private schema deny direct reads or writes", async () => {
  await db.exec("set role authenticated");
  try {
    await assert.rejects(db.query("select * from stamp.customer_memberships"));
    await assert.rejects(db.query("delete from stamp.badge_ledger"));
  } finally {
    await db.exec("reset role");
  }
});
await test("expiry and reward preservation under a rule change", async () => {
  const rules = {
    minimum: 1,
    goal: 2,
    days: 1,
    bonus: 1,
    cap: 4,
    prize: "Haircut",
    cost: 120,
  };
  await o("rules", rules);
  await o("direct", await pay());
  await o("rules", { ...rules, goal: 9, prize: "Different" });
  await o("direct", await pay());
  await db.exec(
    "update stamp.badge_ledger set expires=now()-interval '1 day' where expires is not null",
  );
  const state = await c();
  assert.equal(state.members[0].badges, 2);
  const reward = state.rewards.find((v) => v.state === "available");
  assert.equal(reward.prize, "Haircut");
  await o("redeem", { id: reward.id, member });
  assert.equal((await c()).members[0].badges, 0);
});
await test("ineligible payment, duplicate payment ID and profile consent", async () => {
  await o("service", {
    name: "Trim",
    price: 50,
    active: true,
    eligible: false,
  });
  const t = {
    id: crypto.randomUUID(),
    member,
    service: (await o()).services.find((i) => i.name === "Trim").id,
    amount: 50,
  };
  await o("pay", t);
  await assert.rejects(o("pay", t));
  assert.equal(await o("direct", t), false);
  await c("profile", { name: "Nagaraju", marketing: true, alerts: true });
  assert.equal((await c()).members[0].marketing, true);
  assert.equal((await c()).members[0].badges, 0);
});
await db.close();

await test("WhatsApp stays off by default and requires consent", async () => {
  const { sendOffer } =
    await import("../supabase/functions/_shared/whatsapp.ts");
  const member = { phone: customer, marketing: true, active: true };
  const mock = () => assert.fail("Unexpected request");
  assert.equal((await sendOffer(member, {}, mock)).sent, false);
  assert.equal(
    (
      await sendOffer(
        { ...member, marketing: false },
        { enabled: "true" },
        mock,
      )
    ).sent,
    false,
  );
});
await test("local OTP gates access, binds the phone and invalidates logged-out sessions", async () => {
  const { demoGateway } = await import("../demo.mjs");
  const handle = demoGateway(() => ({ call: async (phone) => phone }));
  const request = { phone: customer, p: { action: "shops" } };
  await assert.rejects(handle(request), /log in again/);
  const verify = (token) =>
    handle({ phone: customer, p: { action: "verify-demo", token } });
  await assert.rejects(verify("123455"), /Incorrect demo OTP/);
  const session = await verify("123456");
  assert.equal(await handle({ ...request, session }), customer);
  await assert.rejects(
    handle({ ...request, phone: owner, session }),
    /log in again/,
  );
  await handle({ ...request, session, p: { action: "logout" } });
  await assert.rejects(handle({ ...request, session }), /log in again/);
});
