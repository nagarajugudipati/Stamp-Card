import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
export const admin = "919000000001",
  owner = "919000000002",
  customer = "919000000003";
export async function database(dir) {
  const db = new PGlite(dir);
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
  const rpc = readFileSync("supabase/migrations/002_rpc.sql", "utf8").replace(
    /^\uFEFF/,
    "",
  );
  if (
    !(await db.query("select to_regnamespace('stamp') ready")).rows[0].ready
  ) {
    await db.exec(
      `create role authenticated;create schema auth;create table auth.users(id uuid primary key default gen_random_uuid(),phone text unique,phone_confirmed_at timestamptz default now());
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;` +
        readFileSync("supabase/migrations/001_stampup.sql", "utf8").replace(
          /^\uFEFF/,
          "",
        ),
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
export function demoPlugin() {
  let ready;
  return {
    name: "local-demo",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__demo", async (req, res) => {
        try {
          if (
            req.method !== "POST" ||
            req.headers["content-type"] !== "application/json" ||
            !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
              req.socket.remoteAddress,
            ) ||
            new URL(req.headers.origin).host !== req.headers.host
          )
            throw Error("Local only");
          let body = "";
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 12000) throw Error("Too large");
          }
          const { phone, p } = JSON.parse(body);
          ready ??= database(".stamp-demo");
          res.end(JSON.stringify({ data: await (await ready).call(phone, p) }));
        } catch (e) {
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    },
  };
}
