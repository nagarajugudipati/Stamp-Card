import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { database } from "./database.mjs";
import { createServer } from "vite";
export async function harness(width = 390, url, shared) {
  const { db, call } = shared || (await database());
  const server = url
    ? null
    : await createServer({
        server: { host: "127.0.0.1", port: 0, hmr: false },
      });
  if (server) {
    await server.listen();
    url = server.resolvedUrls.local[0];
  }
  const browser = await chromium.launch({
    channel: process.env.BROWSER || "msedge",
  });
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const state = { requests: [], email: null, code: null, rate: false };
  const sessions = new Map();
  await page.routeWebSocket(/wss:\/\/.*supabase\.co\//, (ws) => ws.close());
  await page.route("**/*", async (route) => {
    const request = route.request(),
      target = new URL(request.url()),
      path = target.pathname;
    if (target.origin === new URL(url).origin) return route.continue();
    if (target.hostname !== "vewjbykpeutrjigkhxvo.supabase.co")
      return route.abort();
    const send = (json, status = 200) =>
      route.fulfill({
        status,
        json,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "POST,OPTIONS,GET",
        },
      });
    if (request.method() === "OPTIONS") return send({});
    const p = request.postDataJSON() || {};
    if (path === "/auth/v1/otp") {
      state.requests.push(p);
      if (state.rate)
        return send(
          { code: "over_email_send_rate_limit", message: "rate limit" },
          429,
        );
      state.email = p.email;
      state.code = String(randomInt(100000, 1000000));
      return send({});
    }
    if (path === "/auth/v1/verify") {
      if (
        p.type !== "email" ||
        p.email !== state.email ||
        p.token !== state.code
      )
        return send({ code: "otp_expired", message: "Invalid token" }, 403);
      const access_token = crypto.randomUUID();
      sessions.set(access_token, p.email);
      const user = {
        id: crypto.randomUUID(),
        email: p.email,
        email_confirmed_at: new Date().toISOString(),
        aud: "authenticated",
        app_metadata: {},
        user_metadata: {},
      };
      return send({
        access_token,
        expires_in: 3600,
        token_type: "bearer",
        refresh_token: crypto.randomUUID(),
        user,
      });
    }
    if (path === "/auth/v1/logout") return send({});
    if (path === "/rest/v1/rpc/stampup") {
      if (state.dbError) return send({ message: "Database read failed" }, 400);
      const email = sessions.get(request.headers().authorization?.slice(7));
      if (!email) return send({ message: "Unauthorized" }, 401);
      try {
        return send(await call(email, p.p));
      } catch (e) {
        return send({ message: e.message }, 400);
      }
    }
    return send({ message: "Unexpected path " + path }, 400);
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const field = (name, value) =>
    page.locator(".overlay [name=" + name + "]").fill(value);
  async function enter(email, role = "Customer") {
    await click("Log in");
    await click(role);
    await field("email", email);
    await click("Send OTP");
    await page.getByLabel("Digit 1").waitFor();
    assert.equal(state.requests.at(-1).create_user, false);
  }
  async function verify() {
    await page.getByLabel("Digit 1").fill(state.code);
    await click("Verify");
  }
  async function logout() {
    await page.getByTitle("Log out").click();
    await page.waitForSelector("h1");
  }
  async function close() {
    await browser.close();
    if (!shared) await db.close();
    await server?.close();
    assert.deepEqual(errors, []);
  }
  return { page, url, state, click, field, enter, verify, logout, close };
}
