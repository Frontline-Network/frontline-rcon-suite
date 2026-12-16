import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { openDemoPage, VIEWPORTS } from "./helpers.mjs";

// Exercise the real frame bridge and styles. The demo server has no Django admin.
const asset = path => readFileSync(new URL("../../rconweb/static/api/" + path, import.meta.url), "utf8");
const styles = ["layout", "wardogs", "wardogs-colors", "frontline"]
  .map(name => asset("css/admin-" + name + ".css")).join("\n");

for (const [preset, theme] of [["tactical-blue", "frontline"], ["wardogs", "wardogs"]]) {
  test(`embedded administration shares phone controls with ${preset}`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.mobile);
    await page.addInitScript(preset => {
      localStorage.setItem("crcon.demo.appearance.admin", JSON.stringify({ preset, mode: "dark" }));
    }, preset);
    await page.route("**/admin/?*", route => route.fulfill({
      contentType: "text/html",
      body: `<!doctype html>
        <script id="crcon-admin-appearance" type="application/json">{"authenticated":true}</script>
        <script id="crcon-admin-navigation" type="application/json">[{"url":"/admin/auth/user/","title":"Benutzer"}]</script>
        <script>${asset("js/admin-theme.js")}</script><style>${styles}</style>
        <main id="container">
          <form class="crcon-quick-search" hidden><select></select><input type="search"><button>OK</button></form>
          <div class="crcon-admin-cards">
            <article class="crcon-admin-card">
              <div class="crcon-card-icon"></div><h3><a href="/admin/auth/user/">Benutzer</a></h3>
              <div class="crcon-card-actions"><a href="/admin/auth/user/add/">Anlegen</a></div>
            </article>
            <article class="crcon-admin-card">
              <div class="crcon-card-icon"></div><h3>Gruppen</h3>
              <div class="crcon-card-actions"><a class="crcon-add" href="/admin/auth/group/add/">Anlegen</a></div>
            </article>
          </div>
        </main>
        <script>${asset("js/admin-integration.js")}</script>`,
    }));
    await openDemoPage(page, "/administration/");
    const frame = page.frameLocator('iframe[src*="/admin/"]');
    const card = frame.locator(".crcon-admin-card").first();
    const search = frame.getByRole("searchbox");
    await expect(frame.locator("html")).toHaveAttribute("data-crcon-theme", theme);
    await expect(search).toBeVisible();
    await expect(search).toHaveCSS("min-height", "46px");
    await expect(card).toHaveCSS("display", "grid");
    await expect(card.locator(".crcon-card-actions")).toBeHidden();
    // A user with only add permission still needs a reachable link.
    await expect(frame.locator(".crcon-add")).toBeVisible();
    await expect(frame.locator(".crcon-add")).toHaveCSS("min-height", "44px");
    await page.setViewportSize(VIEWPORTS.desktop);
    await expect(search).toBeHidden();
    await expect(card).toHaveCSS("display", "flex");
    await expect(card.locator(".crcon-card-actions")).toBeVisible();
    await expect(frame.locator("html")).toHaveAttribute("data-crcon-theme", theme);
  });
}
