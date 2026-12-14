import { test, expect } from "@playwright/test";
import { openDemoPage, expectNoHorizontalPageOverflow, VIEWPORTS } from "./helpers.mjs";

async function openMessage(page, mode = "ok") {
  await page.setViewportSize(VIEWPORTS.desktop);
  await openDemoPage(page, "/views/live");
  // Observe the actual request bodies after Mirage has installed its transport.
  await page.evaluate((mode) => {
    const original = window.fetch.bind(window);
    const reply = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    const calls = (window.translationCalls = { previews: [], sends: [], templates: [] });
    window.fetch = async (input, options = {}) => {
      const request = new Request(
        input instanceof Request ? input : new URL(input, location.href),
        options
      );
      const url = new URL(request.url);
      const command = url.pathname.split("/").at(-1);
      if (command === "get_player_translation_options") {
        calls.player = url.searchParams.get("player_id");
        return reply({ result: { enabled: mode !== "off", language: "fr" } });
      }
      if (command === "preview_player_message") calls.templates.push(await request.json());
      if (command === "translate_player_message") {
        calls.previews.push(await request.json());
        if (mode === "slow")
          await new Promise((resolve) => {
            window.completeDraft = resolve;
          });
        if (mode === "failure") return reply({ failed: true, error: "unavailable" }, 503);
        return reply({ failed: false, result: { text: "Rejoignez une escouade." } });
      }
      if (command === "message_player") {
        const payload = await request.json();
        calls.sends.push(payload);
        if (mode === "uncertain") return reply({ failed: true }, 502);
        return reply({ arguments: payload, result: true, failed: false });
      }
      return original(input, options);
    };
  }, mode);
  await page.getByTestId("live-player-row-actions-trigger").first().click();
  await page.getByRole("menuitem", { name: "Nachricht senden" }).click();
  const dialog = page.getByRole("dialog", { name: "Nachricht senden" });
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.translationCalls.player)).toBeTruthy();
  return dialog;
}

const calls = (page) => page.evaluate(() => window.translationCalls);
const button = (dialog, name) => dialog.getByRole("button", { name, exact: true });
const source = "Bitte tritt einem Trupp bei.";

test("prefills the saved language, previews privately and sends the edit exactly once", async ({
  page,
}) => {
  const dialog = await openMessage(page);
  await expect(dialog.getByRole("combobox", { name: "Zielsprache" })).toHaveValue("Französisch");
  await dialog.getByLabel("Nachricht", { exact: true }).fill(source);
  expect((await calls(page)).previews).toEqual([]);
  await button(dialog, "Übersetzen").click();
  await expect(dialog.getByLabel("Originaltext", { exact: true })).toHaveValue(source);
  const output = dialog.getByLabel("Übersetzung", { exact: true });
  await expect(output).toHaveValue("Rejoignez une escouade.");
  expect((await calls(page)).previews).toEqual([{ language: "fr", text: source }]);
  expect((await calls(page)).sends).toEqual([]);
  await output.fill("  ");
  await expect(button(dialog, "Bestätigen")).toBeDisabled();
  await output.fill("Merci de rejoindre une escouade.");
  await page.screenshot({ path: test.info().outputPath("review.png") });
  await button(dialog, "Übersetzung senden").evaluate((el) => {
    el.click();
    el.click();
  });
  await expect(dialog.getByText("Erfolgreich", { exact: true })).toBeVisible();
  const record = await calls(page);
  expect(record.templates).toEqual([]);
  expect(record.sends).toHaveLength(1);
  expect(record.sends[0]).toMatchObject({
    player_id: record.player,
    message: "Merci de rejoindre une escouade.",
    reviewed_translation: true,
  });
  expect(JSON.stringify(record.sends)).not.toContain(source);
});

test("late replies cannot enable a changed source or target", async ({ page }) => {
  const dialog = await openMessage(page, "slow");
  await dialog.getByLabel("Nachricht", { exact: true }).fill(source);
  await button(dialog, "Übersetzen").click();
  await expect(button(dialog, "Bestätigen")).toBeDisabled();
  await expect.poll(async () => (await calls(page)).previews.length).toBe(1);
  await dialog.getByLabel("Originaltext", { exact: true }).fill("Geändert");
  await page.evaluate(() => window.completeDraft());
  await expect(dialog.getByText(/Entwurf hat sich geändert/)).toBeVisible();
  await expect(button(dialog, "Bestätigen")).toBeDisabled();
  await expect(dialog.getByLabel("Übersetzung", { exact: true })).toHaveCount(0);
  await dialog.getByRole("combobox", { name: "Zielsprache" }).click();
  await page.getByRole("option", { name: "Englisch", exact: true }).click();
  await button(dialog, "Übersetzen").click();
  await expect.poll(async () => (await calls(page)).previews.length).toBe(2);
  await page.evaluate(() => window.completeDraft());
  await expect(button(dialog, "Übersetzung senden")).toBeEnabled();
  await dialog.getByRole("combobox", { name: "Zielsprache" }).click();
  await page.getByRole("option", { name: "Deutsch", exact: true }).click();
  await expect(button(dialog, "Bestätigen")).toBeDisabled();
  expect((await calls(page)).sends).toEqual([]);
});

test("failed translation requires an explicit return to the original on mobile", async ({
  page,
}) => {
  const dialog = await openMessage(page, "failure");
  await page.setViewportSize(VIEWPORTS.mobile);
  await dialog.getByLabel("Nachricht", { exact: true }).fill(source);
  await button(dialog, "Übersetzen").click();
  await expect(dialog.getByText(/Übersetzung nicht verfügbar/)).toBeVisible();
  await expect(button(dialog, "Nachricht senden")).toBeDisabled();
  await expectNoHorizontalPageOverflow(page);
  await page.screenshot({ path: test.info().outputPath("failure-mobile.png") });
  await button(dialog, "Original verwenden").click();
  expect((await calls(page)).sends).toEqual([]);
  await button(dialog, "Nachricht senden").click();
  await expect.poll(async () => (await calls(page)).sends.length).toBe(1);
  const [send] = (await calls(page)).sends;
  expect(send.message).toBe(source);
  expect(send.reviewed_translation).toBeUndefined();
});

test("an uncertain delivery is reported and never retried", async ({ page }) => {
  const dialog = await openMessage(page, "uncertain");
  await dialog.getByLabel("Nachricht", { exact: true }).fill(source);
  await button(dialog, "Übersetzen").click();
  await button(dialog, "Übersetzung senden").click();
  await expect(dialog.getByText(/Versand nicht bestätigt/)).toBeVisible();
  expect((await calls(page)).sends).toHaveLength(1);
});

test("saved templates keep their existing preview and bypass the service", async ({ page }) => {
  const dialog = await openMessage(page);
  await dialog.getByRole("combobox", { name: "Gespeicherte Nachrichten" }).click();
  await page.getByRole("option", { name: "Regelhinweis" }).click();
  await expect(dialog.getByTestId("action-language-preview")).toContainText(
    "Bitte beachte die Serverregeln."
  );
  await expect(button(dialog, "Übersetzen")).toHaveCount(0);
  await button(dialog, "Bestätigen").click();
  await expect.poll(async () => (await calls(page)).sends.length).toBe(1);
  const record = await calls(page);
  expect(record.previews).toEqual([]);
  expect(record.sends[0].reviewed_translation).toBeUndefined();
});

test("an installation without opt-in keeps ordinary messaging", async ({ page }) => {
  const dialog = await openMessage(page, "off");
  await dialog.getByLabel("Nachricht", { exact: true }).fill(source);
  await expect(button(dialog, "Übersetzen")).toHaveCount(0);
  await button(dialog, "Bestätigen").click();
  await expect.poll(async () => (await calls(page)).sends.length).toBe(1);
  expect((await calls(page)).previews).toEqual([]);
});

for (const [language, title, target, translate, result, send] of [
  ["en", "Send message", "Target language", "Translate", "Translation", "Send translation"],
  ["fr", "Envoyer un message", "Langue cible", "Traduire", "Traduction", "Envoyer la traduction"],
]) {
  test("localized free-text controls in " + language, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop);
    await openDemoPage(page, "/views/live", { language });
    await page.getByTestId("live-player-row-actions-trigger").first().click();
    await page.getByRole("menuitem", { name: title }).click();
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog.getByRole("combobox", { name: target })).toBeVisible();
    const input = dialog.getByLabel("Message", { exact: true });
    await input.fill("a".repeat(501));
    await expect(button(dialog, translate)).toBeDisabled();
    await input.fill(source);
    await button(dialog, translate).click();
    await expect(dialog.getByLabel(result, { exact: true })).toHaveValue(/^\[Demo/);
    await expect(button(dialog, send)).toBeEnabled();
  });
}

test("group messages retain the existing confirmation without a shared translation", async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS.desktop);
  await openDemoPage(page, "/views/team");
  await page.getByRole("button", { name: "Alle auswählen" }).click();
  await page.getByRole("button", { name: "Spieleraktionen" }).first().click();
  await page.getByRole("menuitem", { name: "Nachricht senden" }).click();
  const dialog = page.getByRole("dialog", { name: "Nachricht senden" });
  await dialog.getByLabel("Nachricht", { exact: true }).fill(source);
  await expect(button(dialog, "Übersetzen")).toHaveCount(0);
  await button(dialog, "Weiter").click();
  await expect(button(dialog, "Endgültig ausführen")).toBeVisible();
});
