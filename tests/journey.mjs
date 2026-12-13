import { harness } from "./authHarness.mjs";
import { owner, customer } from "./database.mjs";
const { page, click, verify, enter, logout, close, field, url } =
  await harness();
page.on("dialog", (d) => d.accept());
try {
  async function change(role) {
    await logout();
    await enter(role === "Customer" ? customer : owner, role);
    await verify();
  }
  async function login() {
    await logout();
    await enter("guest@example.test");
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
  await page.goto(url);
  await click("Get my card");
  await field("name", "Guest");
  await field("email", "guest@example.test");
  await field("ref", "STAMP-A7K29");
  await click("Send OTP");
  await page.getByLabel("Digit 1").waitFor();
  await verify();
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
} finally {
  await close();
}
