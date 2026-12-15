import { harness } from "./authHarness.mjs";
import { database, owner, customer } from "./database.mjs";
import assert from "node:assert/strict";
const store = await database();
const first = await harness(390, null, store);
const second = await harness(1280, first.url, store);
async function login(h, email = customer, role = "Customer") {
  await h.page.goto(h.url);
  await h.enter(email, role);
  await h.verify();
  if (role === "Customer") await h.page.waitForSelector(".workspace .pass");
}
try {
  await login(first);
  const code = await first.page.locator(".tiny").innerText();
  await first.page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await login(first);
  assert.equal(await first.page.locator(".tiny").innerText(), code);
  await login(second);
  assert.equal(await second.page.locator(".tiny").innerText(), code);
  await second.logout();
  await login(second, owner, "Salon owner");
  await second.page.getByText(/Nagaraju · SAL001/).click();
  second.page.on("dialog", (d) => d.accept());
  await second.click("Confirm payment & generate QR");
  await second.click("Collect directly");
  await second.page.getByText(/Nagaraju · 4\/5/).waitFor();
  await first.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await first.page.getByText("4 / 5 badges").waitFor();
  await second.click("Analytics");
  await second.page.getByText("Revenue ₹", { exact: false }).first().waitFor();
  await second.page.getByText("800", { exact: true }).first().waitFor();
  await first.page.reload();
  await first.page.getByText("4 / 5 badges").waitFor();
  first.state.dbError = true;
  await first.page.getByLabel("Refresh").click();
  await first.page.getByText("Database read failed").waitFor();
  assert.equal(await first.page.getByText("Try demo").count(), 0);
  console.log(
    "Cleared storage, separate browsers, owner totals, cross-session refresh and read failures passed",
  );
} finally {
  await second.close();
  await first.close();
  await store.db.close();
}
