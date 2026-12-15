import { test, expect } from "@playwright/test";
import {
  openDemoPage,
  expectNoHorizontalPageOverflow,
  VIEWPORTS,
} from "./helpers.mjs";

test.use({ hasTouch: true, storageState: { cookies: [], origins: [] } });

for (const [language, title, install] of [
  ["de", "Apps & Geräte", "Web-App installieren"],
  ["en", "Apps & Devices", "Install web app"],
  ["fr", "Applications et appareils", "Installer l’application web"],
]) {
  test(
    "mobile apps overview and installation steps in " + language,
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 680 });
      const main = await openDemoPage(page, "/apps", { language });
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(
        main.locator('a[href="/apps/discord-report-bot"]')
      ).toBeVisible();
      await expectNoHorizontalPageOverflow(page);
      await main.getByRole("link", { name: install }).tap();
      await expect(page).toHaveURL(/\/apps#install$/);
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(install);
      await expect(main.locator('input[type="password"]')).toHaveCount(0);
      for (const device of ["Android", "iPhone"]) {
        const choice = main.getByRole("button", { name: device, exact: true });
        await choice.tap();
        await expect(choice).toHaveAttribute("aria-pressed", "true");
        await expect(main.locator("ol > li")).toHaveCount(5);
        await expect(main.getByRole("heading", { level: 3 })).toContainText(
          device === "Android" ? "Chrome" : "Safari"
        );
        await expectNoHorizontalPageOverflow(page);
      }
      await page.goBack();
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(title);
    }
  );
}

for (const [preset, viewport] of [
  ["wardogs", VIEWPORTS.mobile],
  ["frontline-gold", VIEWPORTS.desktop],
]) {
  test(
    preset +
      " Windows deep link uses the device code and waits for confirmation",
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.addInitScript(
        (preset) =>
          localStorage.setItem(
            "crcon.demo.appearance.admin",
            JSON.stringify({ preset, mode: "dark", wardogsStyle: "amber" })
          ),
        preset
      );
      const main = await openDemoPage(page, "/apps?desktop_code=fln-7kq9-pm2x");
      await expect(main.getByPlaceholder("FLN-7KQ9-PM2X")).toHaveValue(
        "FLN-7KQ9-PM2X"
      );
      const approve = main.getByRole("button", {
        name: "Windows-App bestätigen",
      });
      await expect(approve).toBeDisabled();
      await page.evaluate(() => {
        const previous = window.fetch.bind(window);
        const json = (body) =>
          new Response(JSON.stringify(body), {
            headers: { "Content-Type": "application/json" },
          });
        window.approvals = [];
        window.fetch = async (input, opts) => {
          if (
            new URL(
              input instanceof Request ? input.url : input,
              location.href
            ).pathname.endsWith("/mobile/v1/desktop-authorizations/approve")
          ) {
            const { user_code, approve } = JSON.parse(opts.body);
            window.approvals.push([opts.method, user_code, approve]);
            return json({
              failed: false,
              result: { state: "approved" },
            });
          }
          return previous(input, opts);
        };
      });
      await main.locator("input[type=password]").fill("demo");
      await expect(approve).toBeEnabled();
      expect(await page.evaluate(() => window.approvals)).toEqual([]);
      await approve.tap();
      await expect(main.getByRole("alert")).toContainText("Bestätigt");
      expect(await page.evaluate(() => window.approvals)).toEqual([
        ["POST", "FLN-7KQ9-PM2X", true],
      ]);
      await main.getByRole("link", { name: "Meine Geräte", exact: true }).tap();
      await expect(page).toHaveURL(/\/apps#devices$/);
      await expect(
        main.getByText("Keine Frontline-Geräte gekoppelt.")
      ).toBeVisible();
      await expectNoHorizontalPageOverflow(page);
    }
  );
}

test("devices on a narrow phone require confirmation before access is revoked", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const main = await openDemoPage(page, "/apps");
  await page.evaluate(() => {
    const previous = window.fetch.bind(window);
    const json = (body) =>
      new Response(JSON.stringify(body), {
        headers: { "Content-Type": "application/json" },
      });
    window.removals = [];
    window.fetch = async (input, opts) => {
      const url = new URL(
        input instanceof Request ? input.url : input,
        location.href
      );
      const device = {
        id: "test-1",
        name: "Frontline-Windows-PC-" + "A".repeat(34),
        platform: "windows",
        username: "demo",
      };
      if (url.pathname.endsWith("/mobile/v1/devices"))
        return json({
          failed: false,
          result: [
            {
              ...device,
              revoked_at: window.removals.length ? "2026-10-12" : null,
            },
          ],
        });
      if (url.pathname.endsWith("/mobile/v1/devices/test-1")) {
        window.removals.push(opts.method);
        return json({ failed: false, result: {} });
      }
      return previous(input, opts);
    };
  });
  await main.locator('a[href="/apps#devices"]').tap();
  const revoke = main.getByRole("button", { name: "Entziehen", exact: true });
  await expect(revoke).toBeVisible();
  await expectNoHorizontalPageOverflow(page);
  const dialog = page.getByRole("dialog");
  await revoke.tap();
  await expect(dialog).toContainText("Frontline-Windows-PC");
  await dialog.getByRole("button", { name: "Abbrechen" }).tap();
  expect(await page.evaluate(() => window.removals)).toEqual([]);
  await revoke.tap();
  await dialog.getByRole("button", { name: "Entziehen", exact: true }).tap();
  await expect(main.getByText("entzogen", { exact: true })).toBeVisible();
  await expect(revoke).toHaveCount(0);
  expect(await page.evaluate(() => window.removals)).toEqual(["DELETE"]);
});

test("Windows links stay reachable when the Vanguard rail becomes an overlay", async ({
  page,
}) => {
  await page.setViewportSize({ width: 915, height: 760 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "crcon.demo.appearance.admin",
      JSON.stringify({ preset: "frontline-gold", mode: "dark" })
    )
  );
  const main = await openDemoPage(page, "/apps?desktop_code=FLN-7KQ9-PM2X");
  await expect(page.getByTestId("desktop-command-rail")).toBeVisible();
  const header = page.getByTestId("desktop-header");
  const menu = await header.getByRole("button").first().boundingBox();
  const status = await header.getByTestId("global-match-status").boundingBox();
  expect(menu.x + menu.width).toBeLessThanOrEqual(status.x);
  const panel = page.getByTestId("desktop-navigation-panel");
  await expect(panel).toHaveCount(0);
  await main.locator('a[href="/apps#install"]').click();
  await expect(
    main.getByRole("button", { name: "iPhone", exact: true })
  ).toBeVisible();
  await page
    .getByTestId("desktop-command-rail")
    .getByRole("button", { name: "Integrationen" })
    .click();
  await expect(panel).toBeVisible();
  await panel.getByRole("link", { name: "Apps & Geräte" }).click();
  await expect(panel).toHaveCount(0);
  await page.setViewportSize(VIEWPORTS.desktop);
  await expect(panel).toBeVisible();
});
