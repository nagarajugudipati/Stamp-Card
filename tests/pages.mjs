import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = process.env.PAGES_URL
  ? null
  : await preview({
      base: "/Stamp-Card/",
      preview: { host: "127.0.0.1", port: 4192, strictPort: true },
    });
const url = process.env.PAGES_URL || "http://127.0.0.1:4192/Stamp-Card/";
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  serviceWorkers: "block",
});
page.setDefaultTimeout(25000);
const external = [];
page.on("request", (r) => {
  if (r.url().startsWith("http") && !r.url().startsWith(url))
    external.push(new URL(r.url()).origin);
});
page.on("pageerror", (e) => console.log(e.message));
page.on("response", (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url());
});
const click = (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
async function verify(token = "123456") {
  await page.getByLabel("Demo OTP").fill(token);
  await click("Verify");
}
async function login() {
  await click("Get my card");
  await page.locator("input[name=phone]").fill("+919000001234");
  await click("Send OTP");
}
try {
  await page.goto(url);
  await login();
  await verify("111111");
  await page.getByText("Incorrect demo OTP").waitFor();
  await verify();
  await page.locator(".workspace .pass").waitFor();
  const code = await page.locator(".tiny").innerText();
  await page.reload();
  await page.locator(".workspace .pass").waitFor();
  assert.equal(await page.locator(".tiny").innerText(), code);
  await page.getByTitle("Log out").click();
  await login();
  await verify();
  await page.locator(".workspace .pass").waitFor();
  assert.equal(await page.locator(".tiny").innerText(), code);
  await click("Demo");
  await click("Salon owner");
  await verify();
  await page
    .getByText(/Guest · /)
    .first()
    .click();
  await page.getByText("Confirm payment & generate QR").waitFor();
  assert.deepEqual(external, []);
  console.log(
    "Pages demo passed: wrong OTP rejected, login, persistent card, logout, returning login, owner access, no external requests",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-450));
  throw e;
} finally {
  await browser.close();
  await server?.close();
}
