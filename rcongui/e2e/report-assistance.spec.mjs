import { expect, test } from "@playwright/test";
import {
  openDemoPage,
  collectRuntimeErrors,
  expectNoHorizontalPageOverflow,
  VIEWPORTS,
} from "./helpers.mjs";

async function open(page, language = "de") {
  await openDemoPage(page, "/apps/discord-report-bot", {
    language,
    query: { demo_discord: "connected" },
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
  await expect(
    section.getByLabel("Spielerassistenz einschalten")
  ).toBeDisabled();
  await section
    .getByLabel("Serverregeln und öffentliche Hilfe")
    .fill("Die Regeln stehen auf unserer Website.");
  await section.getByRole("button", { name: "Regelentwurf erstellen" }).click();
  await expect(
    section.getByLabel("Spielerassistenz einschalten")
  ).not.toBeChecked();
  await section
    .getByLabel("Antwort", { exact: true })
    .fill("Geprüfte öffentliche Antwort.");
  await section
    .getByRole("button", { name: "Geprüften Entwurf freigeben" })
    .click();
  await expect(section.getByText("Freigegeben von: Demo Admin")).toBeVisible();
  await expect(
    section.getByLabel("Spielerassistenz einschalten")
  ).not.toBeChecked();
  await section.getByLabel("Spielerassistenz einschalten").check();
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
    section.getByLabel("Spielerassistenz einschalten")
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
    section.getByLabel("Enable player assistance")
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
  await expect(section.getByText("Saved", { exact: true })).toBeVisible();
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
    section.getByLabel("Enable player assistance")
  ).not.toBeChecked();
  await expectNoHorizontalPageOverflow(page);
  await section
    .getByRole("button", { name: "Save forum settings", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath("forum-setup-mobile.png"),
  });
});
