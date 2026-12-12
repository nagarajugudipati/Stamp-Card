import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  for (const width of [1440, 375]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } });
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    async function verify() {
      await p.getByLabel("Demo OTP").fill("123456");
      await click("Verify");
    }
    async function check() {
      await p.waitForTimeout(500);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "overflow " + p.url(),
      );
      assert.deepEqual(errors, []);
    }
    await p.goto("http://127.0.0.1:5173/");
    await p.waitForSelector("h1");
    await p.evaluate(() => document.fonts.ready);
    await check();
    if (width === 1440) await p.screenshot({ path: "check.jpg" });
    await click("Try demo");
    await click("Customer");
    await p.getByLabel("Demo OTP").fill("111111");
    await click("Verify");
    await p.getByText("Incorrect demo OTP").waitFor();
    await verify();
    await p.waitForSelector(".workspace .pass");
    await check();
    await click("Demo");
    await click("Salon owner");
    await verify();
    await p.getByText(/Nagaraju · SAL001/).click();
    await check();
    await click("Analytics");
    await p.waitForSelector(".recharts-wrapper");
    await check();
    await click("Settings");
    await check();
    await click("Demo");
    await click("Super admin");
    await verify();
    await p.waitForSelector(".gridbox");
    await check();
    console.log("Passed", width);
    await p.close();
  }
} finally {
  await browser.close();
}
