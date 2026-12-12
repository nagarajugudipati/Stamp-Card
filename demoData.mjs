export const admin = "919000000001",
  owner = "919000000002",
  customer = "919000000003";
export async function initializeDemo(db, schema, rpc) {
  async function call(phone, p) {
    if (!/^[1-9]\d{7,14}$/.test(phone)) throw Error("Include country code");
    const result = await db.transaction(async (tx) => {
      const {
        rows: [{ id }],
      } = await tx.query(
        "insert into auth.users(phone) values ($1) on conflict(phone) do update set phone=excluded.phone returning id",
        [phone],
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
  if (
    !(await db.query("select to_regnamespace('stamp') ready")).rows[0].ready
  ) {
    await db.exec(
      `create role authenticated;create schema auth;create table auth.users(id uuid primary key default gen_random_uuid(),phone text unique,phone_confirmed_at timestamptz default now());
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;` +
        schema,
    );
    await db.exec(rpc);
    await call(admin, { action: "shops" });
    await db.exec("update stamp.profiles set admin=true");
    const data = await call(admin, {
      action: "create",
      role: "admin",
      name: "Royal Hair Salon",
      phone: owner,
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
      "update stamp.customer_memberships set code='SAL001', ref='STAMP-A7K29';update stamp.businesses set phone='+919000000002',address='Hyderabad, India'",
    );
    const base = { role: "owner", shop, member };
    const service = (await call(owner, { ...base, action: "read" })).services[0]
      .id;
    for (let i = 0; i < 3; i++) {
      const id = crypto.randomUUID();
      await call(owner, { ...base, id, action: "pay", service, amount: 200 });
      await call(owner, { ...base, id, action: "direct" });
      await db.query(
        "update stamp.transactions set created_at=now()-$1::int*interval '1 day' where id=$2",
        [(2 - i) * 15, id],
      );
    }
  } else await db.exec(rpc);
  return { db, call };
}
