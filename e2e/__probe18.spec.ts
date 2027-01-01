import { test } from "@playwright/test";
import { gotoAndSettle } from "./helpers/nav";
import { loginAs } from "./helpers/auth";

test("probe sessao mock", async ({ page }) => {
  const log = (m: string) => console.log("[P18] " + m);
  page.on("console", (c) => log("console " + c.type() + " " + c.text().slice(0, 200)));
  page.on("response", (r) => {
    if (r.url().includes("8198") && r.status() >= 400) log("resp " + r.status() + " " + r.url().slice(0, 160));
  });
  await loginAs(page);
  log("after loginAs url=" + page.url());
  const ls = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sb-")).map((k) => k + "=" + (localStorage.getItem(k) || "").slice(0, 60)));
  log("LS=" + JSON.stringify(ls));
  await gotoAndSettle(page, "/produtos");
  log("url produtos=" + page.url());
  await page.waitForTimeout(3000);
  log("body=" + (await page.locator("body").innerText()).slice(0, 300).replace(/\n/g, " | "));
});
