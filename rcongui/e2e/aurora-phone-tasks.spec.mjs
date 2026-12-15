import { test, expect } from "@playwright/test";
import { openDemoPage, expectNoHorizontalPageOverflow } from "./helpers.mjs";

test.use({
  storageState: { cookies: [], origins: [] },
  hasTouch: true,
  isMobile: true,
  viewport: { width: 320, height: 710 },
});

const button = (root, name) => root.getByRole("button", { name });
const sheet = (page) => page.getByRole("dialog").last();

test("camera channels are independent switches and only edit a draft", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/admin-cam-notifications");
  const broadcast = main.getByRole("checkbox", { name: /Servernachricht/ });
  const welcome = main.getByRole("checkbox", { name: /Willkommensnachricht/ });
  await expect(welcome).not.toBeChecked();
  await broadcast.tap();
  await expect(broadcast).toBeChecked();
  await expect(welcome).not.toBeChecked();
  await expectNoHorizontalPageOverflow(page);
  await broadcast.tap();
  await expect(broadcast).not.toBeChecked();
});

test("current map is a selection, never an immediate restart", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/maps/change");
  const current = button(main, /^Aktuelle Karte Foy/);
  await current.tap();
  await expect(current).toHaveAttribute("aria-pressed", "true");
  await expect(sheet(page)).toBeHidden();
  await button(main, /neu starten.*Foy/i).tap();
  await expect(sheet(page)).toContainText("Foy");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
});

test("a list opens its scope before edit or removal", async ({ page }) => {
  const main = await openDemoPage(page, "/records/blacklists/manage");
  await expect(button(main, /Löschen/)).toBeHidden();
  await button(main, /Event-Ausschlüsse/).tap();
  await expect(sheet(page)).toContainText("Event-Ausschlüsse");
  await expect(button(sheet(page), /Bearbeiten/)).toBeVisible();
  await expect(button(sheet(page), /Löschen/)).toBeVisible();
  await expectNoHorizontalPageOverflow(page);
});

test("the session review sheet requires a reason and supports cancel", async ({
  page,
}) => {
  const main = await openDemoPage(
    page,
    "/records/session-events?demo_session_review=1"
  );
  const writes = [];
  page.on("request", (r) => {
    if (r.url().includes("resolve_pending_session_event")) writes.push(r.url());
  });
  await button(main, /Ereignis verwerfen/).tap();
  const confirm = sheet(page).getByRole("button").last();
  await expect(confirm).toBeDisabled();
  await sheet(page).getByRole("textbox").fill("Test");
  await expect(confirm).toBeEnabled();
  await button(sheet(page), /Schließen/).tap();
  await expect(sheet(page)).toBeHidden();
  expect(writes).toEqual([]);
});

test("VIP rule editor retains the changed draft on reopen", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/others/vip-rewards");
  const rule = button(main, /Wöchentliche Team-Unterstützung/);
  await rule.tap();
  const toggle = sheet(page).getByRole("checkbox").first();
  await toggle.tap();
  await expect(toggle).toBeChecked();
  await button(sheet(page), /Fertig/).tap();
  await expect(rule).toContainText("Aktiv");
  await rule.tap();
  await expect(toggle).toBeChecked();
  await expectNoHorizontalPageOverflow(page);
});

test("connection summary shows the edited endpoint before save", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/integrations/gtx-server");
  await button(main, /Verbindung/).tap();
  const ip = sheet(page).getByRole("textbox", { name: /Server-IP/ });
  await ip.fill("127.0.0.2");
  await button(sheet(page), /Fertig/).tap();
  await expect(button(main, /Verbindung/)).toContainText("127.0.0.2:10011");
});

test("RCON help command can be renamed in isolation", async ({ page }) => {
  const main = await openDemoPage(
    page,
    "/settings/integrations/rcon-chat-commands"
  );
  await button(main, /!help/).tap();
  await sheet(page).getByRole("textbox").first().fill("!info");
  await expectNoHorizontalPageOverflow(page);
  await button(sheet(page), /Fertig/).tap();
  await expect(button(main, /!info/)).toBeVisible();
  await expect(button(main, /!redeploy/)).toBeVisible();
});
