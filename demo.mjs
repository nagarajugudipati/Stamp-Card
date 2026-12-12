import { PGlite } from "@electric-sql/pglite";
import {
  chmodSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { resolve } from "node:path";
import { initializeDemo } from "./demoData.mjs";
export { admin, owner, customer } from "./demoData.mjs";
export async function database(dir) {
  // OneDrive can mark directories read-only, preventing PGlite from opening its lock file.
  if (process.platform === "win32" && dir && existsSync(dir)) {
    const folders = [
      dir,
      ...readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => resolve(entry.parentPath, entry.name)),
    ];
    for (const folder of folders) {
      const { mode } = statSync(folder);
      if (!(mode & 0o200)) chmodSync(folder, mode | 0o200);
    }
  }
  const db = new PGlite(dir);
  const sql = (file) =>
    readFileSync("supabase/migrations/" + file, "utf8").replace(/^\uFEFF/, "");
  return initializeDemo(db, sql("001_stampup.sql"), sql("002_rpc.sql"));
}
export function demoGateway(loadDatabase) {
  const sessions = new Map();
  return async ({ phone, p, session }) => {
    if (typeof phone !== "string" || !/^[1-9]\d{7,14}$/.test(phone))
      throw Error("Enter a mobile number with country code");
    if (p.action === "verify-demo") {
      if (p.token !== "123456") throw Error("Incorrect demo OTP");
      const id = crypto.randomUUID();
      sessions.set(id, phone);
      return id;
    }
    if (sessions.get(session) !== phone) throw Error("Please log in again");
    if (p.action === "logout") return sessions.delete(session);
    return (await loadDatabase()).call(phone, p);
  };
}
export function demoPlugin() {
  // Vite may reload its config without exiting the process. Keep one database handle.
  const key = Symbol.for("stampup.demo." + resolve(".stamp-demo"));
  const handle = (globalThis[key] ??= (() => {
    let ready;
    return demoGateway(
      () =>
        (ready ??= database(".stamp-demo").catch((error) => {
          ready = undefined;
          throw error;
        })),
    );
  })());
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
          res.end(JSON.stringify({ data: await handle(JSON.parse(body)) }));
        } catch (e) {
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    },
  };
}
