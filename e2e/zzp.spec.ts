import { test } from "@playwright/test";
test("p", async ({ page }) => {
  const errs: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.type().toUpperCase() + " " + m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message.slice(0, 300)));
  await page.goto("/produtos", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(15000);
  console.log("TEXTO_MAIN=" + (await page.locator("main").innerText().catch(() => "")).slice(400, 1200).replace(/\n/g, " | "));
  errs.slice(0, 12).forEach((e) => console.log("LOG " + e));
  console.log("SKELETON=" + await page.locator("[class*=skeleton]").count());
});
