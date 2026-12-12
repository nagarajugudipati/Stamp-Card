import { PGlite } from "@electric-sql/pglite";
import { initializeDemo } from "../demoData.mjs";
import schema from "../supabase/migrations/001_stampup.sql?raw";
import rpc from "../supabase/migrations/002_rpc.sql?raw";
import type { Row } from "./shared";

let ready: ReturnType<typeof initializeDemo> | undefined;
function load() {
  return (ready ??= initializeDemo(
    new PGlite("idb://stampup-pages-v1"),
    schema,
    rpc,
  ));
}

export async function request(phone: string, p: Row, session?: string) {
  const key = "stampup-demo:";
  if (p.action === "verify-demo") {
    if (p.token !== "123456") throw Error("Incorrect demo OTP");
    const id = crypto.randomUUID();
    sessionStorage.setItem(key + id, phone);
    return id;
  }
  if (!session || sessionStorage.getItem(key + session) !== phone)
    throw Error("Please log in again");
  if (p.action === "logout") {
    sessionStorage.removeItem(key + session);
    return true;
  }
  const { call } = await load();
  return call(phone, p);
}
