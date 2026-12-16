import { expect, test } from "@playwright/test";
import { openDemoPage, VIEWPORTS } from "./helpers.mjs";

// Chromium can report an exact 44 CSS px target a few millionths of a pixel
// smaller after device-scale rounding (for example 43.99998474121094).
// Keep the accessibility requirement at 44px while tolerating only that
// subpixel measurement noise; genuinely undersized controls still fail.
const TOUCH_TARGET_ROUNDING_TOLERANCE_PX = 0.01;

const expectMinimumTouchTarget = async (locator, label) => {
  const box = await locator.boundingBox();
  expect(box, `${label} has no visible bounding box`).not.toBeNull();
  expect(
    box.width + TOUCH_TARGET_ROUNDING_TOLERANCE_PX,
    `${label} is narrower than 44px`
  ).toBeGreaterThanOrEqual(44);
  expect(
    box.height + TOUCH_TARGET_ROUNDING_TOLERANCE_PX,
    `${label} is shorter than 44px`
  ).toBeGreaterThanOrEqual(44);
};

const expectInsideViewport = async (locator, viewport, label) => {
  const box = await locator.boundingBox();
  expect(box, `${label} has no visible bounding box`).not.toBeNull();
  expect(box.x, `${label} starts outside the viewport`).toBeGreaterThanOrEqual(
    0
  );
  expect(
    box.x + box.width,
    `${label} extends beyond the viewport`
  ).toBeLessThanOrEqual(viewport.width);
};

test("the mobile app shell stays within a 320px viewport and keeps navigation available", async ({
  page,
}) => {
  const viewport = { width: 320, height: 720 };
  await page.setViewportSize(viewport);
  await openDemoPage(page, "/");

  await expect(page.getByTestId("global-match-status").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Mehr", exact: true })
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    )
    .toBe(true);

  await page.getByRole("button", { name: "Mehr", exact: true }).click();
  const navigation = page.getByTestId("wardogs-navigation-panel");
  await expect(navigation).toBeVisible();
  await expect(
    navigation.getByRole("button", { name: "Moderation" })
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    )
    .toBe(true);
});

test("important mobile navigation controls meet the 44px target size", async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS.mobile);
  await openDemoPage(page, "/");

  const menuButton = page.getByRole("button", { name: "Mehr", exact: true });
  const serverSwitcher = page.getByRole("button", { name: /^Server auswählen/ });
  await expectMinimumTouchTarget(menuButton, "mobile menu button");
  await expectMinimumTouchTarget(serverSwitcher, "server selector");
  await menuButton.click();

  const navigation = page.getByTestId("wardogs-navigation-panel");
  await expectMinimumTouchTarget(
    navigation.getByRole("link", { name: "Übersicht" }),
    "overview workspace"
  );
  await expectMinimumTouchTarget(
    navigation.getByRole("button", { name: "Schließen" }),
    "drawer close button"
  );
  await expectMinimumTouchTarget(
    navigation.getByRole("button", { name: "Sprache" }),
    "language button"
  );
});

for (const [name, viewport] of [
  ["mobile", VIEWPORTS.mobile],
  ["tablet", VIEWPORTS.tablet],
]) {
  test(`important live controls meet the 44px target size on ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openDemoPage(page, "/views/live");

    const filter = page.getByRole("button", { name: "Filter und Live-Ansicht" });
    await expectMinimumTouchTarget(filter, "Live tools");
    await filter.click();
    for (const [label, accessibleName] of [
      [`${name} operations tab`, "Einsatz"],
      [`${name} event-log tab`, "Protokoll"],
    ]) {
      const control = page.getByRole("tab", {
        name: accessibleName,
        exact: true,
      });
      await expectMinimumTouchTarget(control, label);
      await expectInsideViewport(control, viewport, label);
    }
    await expectMinimumTouchTarget(
      page.getByRole("button", { name: "Nachricht an alle Spieler" }),
      `${name} message-all control`
    );
  });
}

test("mobile header keeps the brand and current route separate", async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS.mobile);
  await openDemoPage(page, "/views/live");

  const brand = page.getByRole("img", { name: "Frontline", exact: true });
  const currentRoute = page.getByRole("heading", { name: "Live-Spieler", level: 1 });
  await expect(currentRoute).toBeVisible();

  const brandBox = await brand.boundingBox();
  const routeBox = await currentRoute.boundingBox();
  expect(brandBox).not.toBeNull();
  expect(routeBox).not.toBeNull();
  expect(brandBox.y + brandBox.height).toBeLessThanOrEqual(routeBox.y);
});
