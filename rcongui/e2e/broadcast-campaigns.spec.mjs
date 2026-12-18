import { expect, test } from "@playwright/test";
import {
  collectRuntimeErrors,
  expectNoHorizontalPageOverflow,
  openDemoPage,
  VIEWPORTS,
} from "./helpers.mjs";

const path = "/settings/broadcast-message";

test("activity-based VIP settings expose translations and each trial phase", async ({ page }) => {
  const main = await openDemoPage(page, path);
  const shell = main.getByTestId("campaign-workbench");
  await shell.getByRole("navigation", { name: "Kampagnenbereiche" })
    .getByRole("button", { name: /^VIP-Lebenszyklus/ }).click();
  await shell.getByLabel("Aktivitätsabhängige VIP-Hinweise").check();
  await expect(shell.getByText("Während der aktiven Probe pausiert")).toHaveCount(0);
  await expect(shell.getByText("Einmal pro Besuch, mit Kontaktabstand")).toBeVisible();
  await expect(shell.getByText("Einmal je Phase des Probe-VIP").first()).toBeVisible();
  await expect(shell.getByText("Einmal je Phase der gekauften Laufzeit").first()).toBeVisible();
  await shell.getByText("Sprachvarianten bearbeiten").first().click();
  const translation = shell.getByLabel("English", { exact: true }).first();
  await translation.fill("Free VIP trial on your phone");
  await expect(translation).toHaveValue("Free VIP trial on your phone");
  await expect(shell.getByTestId("config-dirty-indicator")).toBeVisible();
  await expectNoHorizontalPageOverflow(page);
});

test("paid VIP campaign switches and translated messages survive saving", async ({ page }) => {
  const main = await openDemoPage(page, path);
  const shell = main.getByTestId("campaign-workbench");
  const openVip = () => shell.getByRole("navigation", { name: "Kampagnenbereiche" })
    .getByRole("button", { name: /^VIP-Lebenszyklus/ }).click();
  await openVip();
  await shell.getByLabel("Aktivitätsabhängige VIP-Hinweise").check();
  for (const rule of ["paid_active", "paid_expiring", "paid_expired"]) {
    const card = shell.getByTestId(`vip-campaign-${rule}`);
    await expect(card.getByLabel("Aktiviert", { exact: true })).not.toBeChecked();
    await card.getByLabel("Aktiviert", { exact: true }).check();
    const suffix = rule === "paid_active" ? "" : " {expires_at}";
    await card.getByLabel("Persönliche Ingame-Nachricht", { exact: true }).fill(`VIP ${rule}${suffix}`);
    await card.getByText("Sprachvarianten bearbeiten").click();
    await card.getByLabel("English", { exact: true }).fill(`Paid VIP ${rule}${suffix}`);
  }
  await shell.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(shell.getByTestId("config-dirty-indicator")).toHaveCount(0);
  await openVip();
  for (const rule of ["paid_active", "paid_expiring", "paid_expired"]) {
    const card = shell.getByTestId(`vip-campaign-${rule}`);
    const suffix = rule === "paid_active" ? "" : " {expires_at}";
    await expect(card.getByLabel("Aktiviert", { exact: true })).toBeChecked();
    await expect(card.getByLabel("Persönliche Ingame-Nachricht", { exact: true })).toHaveValue(`VIP ${rule}${suffix}`);
    if ((await card.locator("details").getAttribute("open")) === null) {
      await card.getByText("Sprachvarianten bearbeiten").click();
    }
    await expect(card.getByLabel("English", { exact: true })).toHaveValue(`Paid VIP ${rule}${suffix}`);
  }
});

for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
  test(`campaign workbench stays usable on ${viewportName}`, async ({
    page,
  }) => {
    const runtimeErrors = collectRuntimeErrors(page);
    await page.setViewportSize(viewport);
    const main = await openDemoPage(page, path);
    const shell = main.getByTestId("campaign-workbench");

    await expect(
      shell.getByRole("heading", { name: "Kampagnen", exact: true })
    ).toBeVisible();
    await expect(
      shell.getByRole("group", { name: "Betriebsart der Kampagnen" })
    ).toBeVisible();
    if (viewportName === "desktop") {
      await expect(shell.getByRole("navigation", { name: "Kampagnenbereiche" })).toBeVisible();
      await expect(shell.getByTestId("config-save-button")).toBeVisible();
    } else {
      await expect(shell.getByRole("button", { name: /^Kampagnenbereiche ·/ })).toBeVisible();
      await expect(shell.getByText("Alle Änderungen gespeichert", { exact: true })).toBeVisible();
    }
    await expectNoHorizontalPageOverflow(page);
    expect(runtimeErrors).toEqual([]);
  });
}

test("direct campaign translations survive saving and stay out of public broadcasts", async ({ page }) => {
  const shell = (await openDemoPage(page, path)).getByTestId("campaign-workbench");
  await shell.getByRole("navigation", { name: "Kampagnenbereiche" })
    .getByRole("button", { name: /^Kampagnen/ }).click();
  await expect(shell.getByText(/^Sprachvarianten/)).toHaveCount(0);
  await shell.getByRole("combobox", { name: "Auslieferungskanal" }).click();
  await page.getByRole("option", { name: "Direkte Spielernachricht" }).click();
  await shell.getByText("Sprachvarianten", { exact: true }).click();
  await shell.getByLabel("Englisch", { exact: true }).fill("Please use your microphone");
  await shell.getByLabel("Deutsch", { exact: true }).fill("Bitte nutze dein Mikrofon");
  await shell.getByLabel("Französisch", { exact: true }).fill("Merci d’utiliser votre micro");
  await shell.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(shell.getByTestId("config-dirty-indicator")).toHaveCount(0);
  await shell.getByText("Discord-Community", { exact: true }).first().click();
  await expect(shell.getByText(/^Sprachvarianten/)).toHaveCount(0);
  await shell.getByText("VIP-Zugang", { exact: true }).first().click();
  await shell.getByText(/^Sprachvarianten/).click();
  await expect(shell.getByLabel("Englisch", { exact: true })).toHaveValue("Please use your microphone");
  await expect(shell.getByLabel("Deutsch", { exact: true })).toHaveValue("Bitte nutze dein Mikrofon");
  await expect(shell.getByLabel("Französisch", { exact: true })).toHaveValue("Merci d’utiliser votre micro");
  await expectNoHorizontalPageOverflow(page);
});

test("campaign list keeps one focused editor and confirms deletion", async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS.desktop);
  const main = await openDemoPage(page, path);
  const shell = main.getByTestId("campaign-workbench");
  const navigation = shell.getByRole("navigation", {
    name: "Kampagnenbereiche",
  });

  await navigation.getByRole("button", { name: /^Kampagnen/ }).click();
  await expect(
    shell.getByText("Kampagnenliste", { exact: true })
  ).toBeVisible();
  await expect(shell.getByLabel("Kampagnenname")).toHaveCount(1);

  await shell.getByText("Neu", { exact: true }).click();
  await expect(shell.getByTestId("config-dirty-indicator")).toBeVisible();
  await expect(shell.getByLabel("Kampagnenname")).toHaveValue("");

  await shell.getByRole("button", { name: "Löschen" }).click();
  const dialog = page.getByRole("dialog", { name: "Kampagne löschen?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect(dialog).toHaveCount(0);
});

test("campaign mode and delivery sections expose the operational controls", async ({
  page,
}) => {
  const main = await openDemoPage(page, path);
  const shell = main.getByTestId("campaign-workbench");
  const navigation = shell.getByRole("navigation", {
    name: "Kampagnenbereiche",
  });

  await shell.getByRole("button", { name: "Gemischt" }).click();
  await expect(shell.getByTestId("config-dirty-indicator")).toBeVisible();

  await navigation.getByRole("button", { name: /^Versand/ }).click();
  await expect(shell.getByLabel("Globaler Sendetakt")).toBeVisible();
  await expect(shell.getByLabel("Mindestabstand je Spieler")).toBeVisible();
});

test("broadcast intervals use seconds and activity distinguishes acknowledgements", async ({ page }) => {
  const main = await openDemoPage(page, path);
  const shell = main.getByTestId("campaign-workbench");
  const navigation = shell.getByRole("navigation", { name: "Kampagnenbereiche" });
  await navigation.getByRole("button", { name: /^Kampagnen/ }).click();
  await shell.getByText("Neu", { exact: true }).click();
  const interval = shell.getByLabel("Abstand zur nächsten Nachricht (Sekunden)");
  await expect(interval).toHaveValue("900");
  await interval.fill("30");
  await expect(interval).toHaveValue("30");
  await expect(shell.getByText("Bitte eine ganze Zahl von 1 bis 86400 Sekunden angeben.")).toHaveCount(0);
  await navigation.getByRole("button", { name: /^Aktivität/ }).click();
  await expect(shell.getByText("Broadcast-Aktivität", { exact: true })).toBeVisible();
  await expect(shell.getByText(/Eine Serverbestätigung belegt nicht die Anzeige/)).toBeVisible();
  await expectNoHorizontalPageOverflow(page);
});
