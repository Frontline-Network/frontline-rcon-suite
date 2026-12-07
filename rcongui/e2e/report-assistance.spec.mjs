import { expect, test } from "@playwright/test";
import {
  openDemoPage,
  collectRuntimeErrors,
  expectNoHorizontalPageOverflow,
  VIEWPORTS,
} from "./helpers.mjs";

async function open(page, language = "de", query = {}) {
  await openDemoPage(page, "/apps/discord-report-bot", {
    language,
    query: { demo_discord: "connected", ...query },
  });
  await expect(page.getByTestId("discord-wizard-step-test")).toBeVisible();
  const wizard = page.getByRole("navigation", {
    name:
      language === "de"
        ? "Einrichtungsfortschritt Discord Report Bot"
        : "Discord Report Bot setup progress",
  });
  const label = language === "de" ? "KI & Report-Admin" : "AI & report admin";
  if (page.viewportSize().width < 600) {
    await wizard.getByRole("combobox").click();
    await page
      .getByRole("option", { name: `5. ${label}`, exact: true })
      .click();
  } else await wizard.getByRole("button", { name: label, exact: true }).click();
  return page.getByRole("region", {
    name:
      language === "de"
        ? "Spielerassistenz und Fallakten"
        : "Player assistance and case files",
    exact: true,
  });
}

test("draft review and approval are separate from activation and rule changes need reapproval", async ({
  page,
}, testInfo) => {
  const errors = collectRuntimeErrors(page);
  const section = await open(page);
  await page
    .getByRole("tab", { name: "Spielerassistenz", exact: true })
    .click();
  await expect(
    section.getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
  ).toBeDisabled();
  await section
    .getByLabel("Serverregeln und öffentliche Hilfe")
    .fill("Die Regeln stehen auf unserer Website.");
  await section.getByRole("button", { name: "Regelentwurf erstellen" }).click();
  await expect(
    section.getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
  ).not.toBeChecked();
  await section
    .getByLabel("Antwort", { exact: true })
    .fill("Geprüfte öffentliche Antwort.");
  await section
    .getByRole("button", { name: "Geprüften Entwurf freigeben" })
    .click();
  await expect(section.getByText("Freigegeben von: Demo Admin")).toBeVisible();
  await expect(
    section.getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
  ).not.toBeChecked();
  await section
    .getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
    .check();
  await section
    .getByRole("button", { name: "Einstellungen speichern", exact: true })
    .click();
  await expect
    .poll(async () =>
      page.evaluate(
        async () =>
          (
            await (await fetch("/api/discord/v1/assistance/config")).json()
          ).result.config.enabled
      )
    )
    .toBe(true);
  const config = await page.evaluate(
    async () =>
      (
        await (await fetch("/api/discord/v1/assistance/config")).json()
      ).result.config
  );
  expect(config).toMatchObject({
    enabled: true,
    mode: "shadow",
    new_actions_enabled: false,
  });
  expect(config.profile.public_knowledge[0].answer).toBe(
    "Geprüfte öffentliche Antwort."
  );
  await section
    .getByLabel("Antwort", { exact: true })
    .fill("Noch nicht freigegebene Änderung.");
  await expect(
    section.getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
  ).toBeEnabled(); // An enabled service must still be switchable off.
  await section
    .getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
    .uncheck();
  await expect(
    section.getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
  ).toBeDisabled();
  await expect(
    section.getByRole("button", { name: "Geprüften Entwurf freigeben" })
  ).toBeEnabled();
  expect(errors).toEqual([]);
  await section.screenshot({
    path: testInfo.outputPath("assistance-review.png"),
  });
});

test("mobile settings show safe defaults and allow forum setup without enabling AI", async ({
  page,
}, testInfo) => {
  await page.setViewportSize(VIEWPORTS.mobile);
  const section = await open(page, "en");
  await expect(
    section.getByRole("checkbox", {
      name: "Enable player assistance",
      exact: true,
      includeHidden: true,
    })
  ).not.toBeChecked();
  await expect(section.getByLabel("Allow new rule actions")).not.toBeChecked();
  await expect(
    section.getByLabel("Case files in private forum")
  ).toBeDisabled();
  await section
    .getByRole("combobox", { name: "Choose forum", exact: true })
    .click();
  await expect(
    page.getByRole("option", { name: /Public discussion/ })
  ).toHaveAttribute("aria-disabled", "true");
  await page
    .getByRole("option", { name: "Private reports", exact: true })
    .click();
  await section.getByLabel("Case files in private forum").check();
  await section
    .getByRole("button", { name: "Save forum settings", exact: true })
    .click();
  await expect(
    section.getByText("Forum settings saved", { exact: true })
  ).toBeVisible();
  await expect
    .poll(async () =>
      page.evaluate(
        async () =>
          (
            await (await fetch("/api/discord/v1/assistance/config")).json()
          ).result.config.forum_tags
      )
    )
    .toMatchObject({ cheating: "5", priority_high: "6" });
  await expect(
    section.getByRole("checkbox", {
      name: "Enable player assistance",
      exact: true,
      includeHidden: true,
    })
  ).not.toBeChecked();
  await expectNoHorizontalPageOverflow(page);
  const formBounds = await page
    .getByTestId("discord-wizard-step-ai")
    .boundingBox();
  expect(formBounds.x + formBounds.width).toBeLessThanOrEqual(
    page.viewportSize().width
  );
  await section
    .getByRole("button", { name: "Save forum settings", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath("forum-setup-mobile.png"),
  });
});

test("legacy empty approval is explained and cannot activate assistance", async ({
  page,
}) => {
  const section = await open(page, "de", { demo_assistance: "empty-approved" });
  await page
    .getByRole("tab", { name: "Spielerassistenz", exact: true })
    .click();
  await expect(
    section.getByText("Noch kein nutzbares Regelprofil", { exact: true })
  ).toBeVisible();
  await expect(section).toContainText(
    "Die gespeicherte Freigabe enthält keine Antworten und keine Regeln."
  );
  await expect(section.getByText(/Freigegeben von:/)).toHaveCount(0);
  await expect(
    section.getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
  ).toBeDisabled();
  await expect(
    section.getByRole("button", { name: "Geprüften Entwurf freigeben" })
  ).toHaveCount(0);
});

test("approving and enabling assistance preserves unsaved forum edits", async ({
  page,
}) => {
  const section = await open(page);
  await section
    .getByRole("combobox", { name: "Forum auswählen", exact: true })
    .click();
  await page
    .getByRole("option", { name: "Private reports", exact: true })
    .click();
  await section.getByLabel("Fallakten im privaten Forum").check();
  await page
    .getByRole("tab", { name: "Spielerassistenz", exact: true })
    .click();
  await section
    .getByLabel("Serverregeln und öffentliche Hilfe")
    .fill("Die Regeln stehen auf unserer Website.");
  await section.getByRole("button", { name: "Regelentwurf erstellen" }).click();
  await section
    .getByRole("button", { name: "Geprüften Entwurf freigeben" })
    .click();
  await expect(section.getByText("Freigegeben von: Demo Admin")).toBeVisible();
  await section
    .getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
    .check();
  await section
    .getByRole("button", { name: "Einstellungen speichern", exact: true })
    .click();
  await expect(
    section.getByText("Spielerassistenz-Einstellungen gespeichert", {
      exact: true,
    })
  ).toBeVisible();
  const config = await page.evaluate(
    async () =>
      (
        await (await fetch("/api/discord/v1/assistance/config")).json()
      ).result.config
  );
  expect(config).toMatchObject({
    enabled: true,
    forum_enabled: false,
    forum_id: "",
  });
  await page.getByRole("tab", { name: "Fallakten", exact: true }).click();
  await expect(section.getByLabel("Fallakten im privaten Forum")).toBeChecked();
  await expect(
    section.getByText("Ungespeicherte Änderungen", { exact: true }).first()
  ).toBeVisible();
  await section
    .getByRole("button", { name: "Forum-Einstellungen speichern", exact: true })
    .click();
  await expect(
    section.getByText("Forum-Einstellungen gespeichert", { exact: true })
  ).toBeVisible();
  await page
    .getByRole("tab", { name: "Spielerassistenz", exact: true })
    .click();
  await expect(
    section.getByRole("checkbox", {
      name: "Spielerassistenz einschalten",
      exact: true,
      includeHidden: true,
    })
  ).toBeChecked();
});
