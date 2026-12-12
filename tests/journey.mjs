import { chromium } from "playwright";
import { database, demoGateway } from "../demo.mjs";
const { db, call } = await database();
const handle = demoGateway(() => ({ call }));
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(6000);
  page.on("pageerror", console.error);
  page.on("dialog", (d) => d.accept());
  await page.route("**/__demo", async (route) => {
    const body = route.request().postDataJSON();
    try {
      await route.fulfill({ json: { data: await handle(body) } });
    } catch (e) {
      await route.fulfill({ json: { error: e.message } });
    }
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  async function verify() {
    await page.getByLabel("Demo OTP").fill("123456");
    await click("Verify");
  }
  async function change(role) {
    await click("Demo");
    await click(role);
    if (role !== "Register new customer") await verify();
  }
  async function login() {
    await change("Register new customer");
    await page.locator(".overlay [name=phone]").fill("919999111222");
    await click("Continue locally");
    await verify();
  }
  async function collect() {
    await change("Salon owner");
    await page
      .getByText(/Guest · /)
      .first()
      .click();
    await click("Confirm payment & generate QR");
    await page.waitForSelector(".break-all .qr");
    const token = (await page.locator(".break-all p").innerText()).split(
      " ",
    )[0];
    const svg = await page
      .locator(".break-all .qr")
      .evaluate((el) => new XMLSerializer().serializeToString(el));
    await login();
    if (process.env.CAMERA)
      await page.evaluate(async (svg) => {
        const img = new Image();
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 600;
        const ctx = canvas.getContext("2d");
        navigator.mediaDevices.getUserMedia = async () => {
          const stream = canvas.captureStream(10);
          setInterval(() => {
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, 600, 600);
            ctx.drawImage(img, 75, 75, 450, 450);
          }, 80);
          return stream;
        };
      }, svg);
    await click("Scan QR");
    if (!process.env.CAMERA) {
      await page.locator("[name=code]").fill(token);
      await click("Continue");
    }
    await page.waitForSelector(".workspace .pass");
  }
  await page.goto("http://127.0.0.1:5173/");
  await click("Get my card");
  await page.locator(".overlay [name=phone]").fill("919999111222");
  await click("Continue locally");
  await verify();
  await page.locator("[name=name]").fill("Guest");
  await page.locator("[name=ref]").fill("STAMP-A7K29");
  await click("Create membership");
  await page.waitForSelector(".workspace .pass");
  await collect();
  await change("Customer");
  await page.getByText("4 / 5 badges").waitFor();
  await change("Salon owner");
  await page.getByText(/Nagaraju · SAL001/).click();
  await click("Confirm payment & generate QR");
  await click("Collect directly");
  await click("Redeem free Haircut");
  await change("Customer");
  await page.getByText("0 / 5 badges").waitFor();
  console.log("Referral, QR, direct collection, redemption and reset passed");
} catch (e) {
  console.log(
    (await browser.contexts()[0].pages()[0].locator("body").innerText()).slice(
      -650,
    ),
  );
  throw e;
} finally {
  await browser.close();
  await db.close();
}
