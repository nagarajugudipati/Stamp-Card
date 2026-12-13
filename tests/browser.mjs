import { harness } from "./authHarness.mjs";
import { owner, customer, admin } from "./database.mjs";
import assert from "node:assert/strict";
for (const width of [375, 1440]) {
  const { page, url, state, click, field, enter, verify, logout, close } =
    await harness(width);
  const layout = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  try {
    await page.clock.install();
    await page.goto(url);
    await click("Get my card");
    await field("name", "Guest");
    await field("email", "guest@example.test");
    await field("ref", "STAMP-A7K29");
    state.rate = true;
    await click("Send OTP");
    await page.getByText(/Too many requests/).waitFor();
    state.rate = false;
    await click("Send OTP");
    await page.getByLabel("Digit 1").waitFor();
    assert.equal(state.requests.at(-1).create_user, true);
    await layout();
    await page.getByLabel("Digit 1").press("2");
    assert.ok(
      await page
        .getByLabel("Digit 2")
        .evaluate((e) => e === document.activeElement),
    );
    await page
      .getByLabel("Digit 1")
      .fill(String((Number(state.code) + 1) % 1000000).padStart(6, "0"));
    await click("Verify");
    await page.getByText(/invalid or expired|Incorrect code/i).waitFor();
    await page.clock.fastForward(61000);
    await click("Resend OTP");
    await page.waitForTimeout(200);
    assert.equal(state.requests.length, 3);
    await page.clock.fastForward(601000);
    await page.getByText(/Code expired/).waitFor();
    await click("Change email");
    await click("Send OTP");
    await page.getByLabel("Digit 1").waitFor();
    await page.getByLabel("Digit 1").evaluate((el, token) => {
      const d = new DataTransfer();
      d.setData("text", token);
      el.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: d, bubbles: true }),
      );
    }, state.code);
    await click("Verify");
    await page.waitForSelector(".workspace .pass");
    const code = await page.locator(".tiny").innerText();
    await layout();
    await page.reload();
    await page.waitForSelector(".workspace .pass");
    assert.equal(await page.locator(".tiny").innerText(), code);
    await logout();
    await enter("guest@example.test");
    await verify();
    await page.waitForSelector(".workspace .pass");
    assert.equal(await page.locator(".tiny").innerText(), code);
    await logout();
    await enter(customer);
    await verify();
    await page.getByText("3 / 5 badges").waitFor();
    await logout();
    await enter(owner, "Salon owner");
    await verify();
    await page.getByText(/Nagaraju · SAL001/).click();
    await layout();
    await click("Analytics");
    await page.waitForSelector(".recharts-wrapper");
    await layout();
    await click("Settings");
    await logout();
    await enter(admin, "Super admin");
    await verify();
    await page.waitForSelector(".gridbox");
    await layout();
    await logout();
    await page.goto(url + "owner");
    await page.getByText("Send OTP").waitFor();
    assert.equal(await page.locator(".workspace").count(), 0);
    console.log("Email OTP UI, role access, session and layout passed", width);
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-440));
    throw e;
  } finally {
    await close();
  }
}
