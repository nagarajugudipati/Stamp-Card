import { preview } from "vite";
import { harness } from "./authHarness.mjs";
import { customer } from "./database.mjs";
const server = await preview({
  base: "/Stamp-Card/",
  preview: { host: "127.0.0.1", port: 4192, strictPort: true },
});
try {
  const { page, url, enter, verify, close } = await harness(
    390,
    "http://127.0.0.1:4192/Stamp-Card/",
  );
  try {
    await page.goto(url);
    await enter(customer);
    await verify();
    await page.getByText("3 / 5 badges").waitFor();
    await page.reload();
    await page.getByText("3 / 5 badges").waitFor();
    console.log("Pages build, email login and reload passed");
  } finally {
    await close();
  }
} finally {
  await server.close();
}
