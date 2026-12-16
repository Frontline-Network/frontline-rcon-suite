import { expect, test } from "@playwright/test";
import {
  collectRuntimeErrors,
  expectNoHorizontalPageOverflow,
  openDemoPage,
  VIEWPORTS,
} from "./helpers.mjs";

const pages = [
  {
    path: "/settings/others/game-server",
    title: "Gameserver-Verbindung",
    sections: ["Verbindungspool", "Leistungsdiagnose"],
  },
  {
    path: "/settings/others/crcon",
    title: "RCON-Einstellungen",
    sections: [
      "Identität & Links",
      "Zugriff & Weitergabe",
      "Aktualisierungsraten",
      "Windows-Store-Spieler",
      "Nachrichtenrahmen",
    ],
  },
  {
    path: "/settings/others/steam",
    title: "Steam-API",
    sections: ["Zugangsdaten"],
  },
  {
    path: "/settings/others/log-stream",
    title: "Log-Stream",
    sections: ["Puffer & Start", "Aktualisierung"],
    hasMode: true,
  },
  {
    path: "/settings/others/watch-kill-rate",
    title: "Killrate überwachen",
    sections: [
      "Zeitsteuerung",
      "Schwellenwerte",
      "Ausnahmen",
      "Benachrichtigungen",
    ],
    hasMode: true,
  },
];

for (const preset of ["wardogs", "frontline-gold"]) {
  for (const size of ["mobile", "desktop"]) {
    test(`nullable Steam key remains masked on ${size} in ${preset}`, async ({
      page,
    }) => {
      await page.addInitScript((preset) => {
        localStorage.setItem(
          "crcon.demo.appearance.admin",
          JSON.stringify({ preset, mode: "dark" })
        );
      }, preset);
      await page.setViewportSize(VIEWPORTS[size]);
      const main = await openDemoPage(page, "/settings/others/steam");
      await expect(page.locator("html")).toHaveAttribute(
        "data-theme-preset",
        preset
      );
      if (size === "mobile") {
        await main.getByRole("button", { name: /••••/ }).click();
      }
      const input = page.locator('input[type="password"]:visible');
      await expect(input).toHaveValue("demo-steam-web-api-key");
      await expect(page.locator("body")).not.toContainText(
        "demo-steam-web-api-key"
      );
      await input.fill("local-key-replacement");
      await expect(input).toHaveAttribute("type", "password");
      await expect(page.locator("body")).not.toContainText(
        "local-key-replacement"
      );
    });
  }
}

for (const size of ["desktop", "mobile"]) {
  test(`Game standby is opt-in and reversible on ${size}`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[size]);
    const main = await openDemoPage(page, "/settings/others/game-server");
    const shell = main.getByTestId("config-page-shell");
    const toggle = shell.getByRole("checkbox", { name: "Kein Spielserver" });
    await expect(shell.getByText(/Pausiert alle Verbindungen zum Spielserver/)).toBeVisible();
    await expect(toggle).not.toBeChecked();
    await shell.getByText("Kein Spielserver", { exact: true }).click();
    await expect(toggle).toBeChecked();
    await expect(shell.getByTestId("config-save-button")).toBeEnabled();
    await expectNoHorizontalPageOverflow(page);
    await shell.getByText("Kein Spielserver", { exact: true }).click();
    await expect(toggle).not.toBeChecked();
    await expect(shell.getByText("Alle Änderungen gespeichert", { exact: true })).toBeVisible();
  });
}

for (const configPage of pages) {
  test(`${configPage.title} uses a tailored system form`, async ({ page }) => {
    const runtimeErrors = collectRuntimeErrors(page);
    await page.setViewportSize(VIEWPORTS.desktop);
    const main = await openDemoPage(page, configPage.path);
    const shell = main.getByTestId("config-page-shell");
    const navigation = shell.getByRole("navigation", {
      name: "Konfigurationsbereiche",
    });

    await expect(
      main.getByRole("heading", { name: configPage.title, exact: true })
    ).toBeVisible();
    await expect(navigation).toBeVisible();
    await expect(shell).not.toContainText(
      "Konfiguriere diesen Bereich sicher über das geführte Formular."
    );
    await expect(shell.getByTestId("config-json-editor")).toHaveCount(0);

    if (configPage.hasMode) {
      await expect(
        shell.getByRole("group", { name: "Betriebsmodus" })
      ).toBeVisible();
    }

    for (const section of configPage.sections) {
      const sectionButton = navigation.getByRole("button", {
        name: new RegExp(`^${section}`),
      });
      await expect(sectionButton).toBeVisible();
      await sectionButton.click();
      await expect(sectionButton).toHaveAttribute("aria-current", "step");
      await expect(
        shell.getByRole("region", { name: section, exact: true })
      ).toBeVisible();
    }

    await expect(shell.getByTestId("config-save-button")).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    expect(
      runtimeErrors.filter((error) => !error.startsWith("console: Warning:"))
    ).toEqual([]);
  });
}

for (const path of [
  "/settings/others/crcon",
  "/settings/others/watch-kill-rate",
]) {
  test(`${path} stays usable on a narrow viewport`, async ({ page }) => {
    const runtimeErrors = collectRuntimeErrors(page);
    await page.setViewportSize(VIEWPORTS.mobile);
    const main = await openDemoPage(page, path);
    const shell = main.getByTestId("config-page-shell");

    await expect(shell.getByRole("button", { name: /^Bereich auswählen ·/ })).toBeVisible();
    await expect(shell.getByText("Alle Änderungen gespeichert", { exact: true })).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    expect(
      runtimeErrors.filter((error) => !error.startsWith("console: Warning:"))
    ).toEqual([]);
  });
}
