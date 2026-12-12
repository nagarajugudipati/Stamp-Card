import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
for (const name of readdirSync("dist/assets").filter((n) => n.endsWith(".js")))
  assert.doesNotMatch(
    readFileSync("dist/assets/" + name, "utf8"),
    /__demo|verify-demo|Demo OTP|"123456"|919000000003|\.stamp-demo/,
  );
const server = await preview({
  preview: { host: "127.0.0.1", port: 4191, strictPort: true },
});
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.goto("http://127.0.0.1:4191/");
  await page.waitForSelector("h1");
  assert.equal(await page.getByText("Try demo").count(), 0);
  await page.getByText("Get my card").click();
  await page.getByText("Send OTP").waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.context().setOffline(true);
  await page.goto("http://127.0.0.1:4191/customer");
  await page.getByText(/Reconnect to check/).waitFor();
  console.log("Production demo exclusion and offline fallback passed");
} finally {
  await browser.close();
  await server.close();
}
