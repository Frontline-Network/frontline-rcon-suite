import { test, expect } from "@playwright/test";

const version = process.env.RELEASE_VERSION;
test.skip(!["v0.9.44", "v0.9.45", "v0.9.46", "v0.9.47", "v0.9.48", "v0.9.49", "v0.9.50", "v0.9.51", "v0.9.52", "v0.9.53"].includes(version), "published image-pair language contract");

const labels = {
  en: {
    title: "Update channel", subtitle: "News and changelogs for this RCON installation.",
    markRead: "Mark as read", refresh: "Reload", search: "Search changelogs",
    history: "Version history", language: "Language", installed: "Installed on this RCON",
  },
  fr: {
    title: "Canal de mise à jour", subtitle: "Actualités et journaux de modifications de cette installation RCON.",
    markRead: "Marquer comme lu", refresh: "Recharger", search: "Rechercher dans les journaux de modifications",
    history: "Historique des versions", language: "Langue", installed: "Installé sur ce RCON",
  },
};

async function expectCatalog(page, language) {
  const text = labels[language];
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  const header = page.getByTestId("page-header");
  await expect(header.getByRole("heading", { level: 1, name: text.title, exact: true })).toBeVisible();
  await expect(header).toContainText(text.subtitle);
  await expect(header.getByRole("button", { name: text.markRead, exact: true })).toBeVisible();
  await expect(header.getByRole("button", { name: text.refresh, exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: text.search, exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: text.history, exact: true })).toBeVisible();
  await expect(page.getByText(text.installed, { exact: true })).toBeVisible();
  await expect(page.locator("#release-heading")).toContainText(version);
  const article = page.getByRole("article");
  const localized = {
    "v0.9.47": {
      en: "Aurora on desktop and mobile", fr: "Aurora sur ordinateur et mobile",
      de: "Aurora auf Desktop und Smartphone", setting: "p261214scan01",
    },
    "v0.9.48": {
      en: "Warfare geofences for both games", fr: "Zones de contrôle en mode Warfare pour les deux jeux",
      de: "Warfare-Geofences für beide Spiele", setting: "HLL_OPERATOR_RESOURCES=true",
    },
    "v0.9.50": {
      en: "Geofences in all game modes", fr: "Zones de contrôle dans tous les modes de jeu",
      de: "Geofences in allen Spielmodi", setting: "Domination",
    },
    "v0.9.53": {
      en: "HQ protection when the objective is unknown", fr: "Protection des QG quand l’objectif est inconnu",
      de: "HQ-Schutz bei unbekanntem Ziel", setting: "node_roles",
    },
    "v0.9.52": {
      en: "Both HQs on the live map", fr: "Les deux QG sur la carte en direct",
      de: "Beide HQs auf der Live-Karte", setting: "Skirmish",
    },
    "v0.9.51": {
      en: "Live map for HLL and HLL Vietnam", fr: "Carte en direct pour HLL et HLL Vietnam",
      de: "Live-Karte für HLL und HLL Vietnam", setting: "Warfare",
    },
  };
  const titles = localized[version === "v0.9.49" ? "v0.9.48" : version];
  if (titles) {
    await expect(article.getByRole("heading", { name: titles[language], exact: true })).toBeVisible();
    await expect(article).not.toContainText(titles[language === "en" ? "fr" : "en"]);
    await expect(article).not.toContainText(titles.de);
    await expect(article).toContainText(titles.setting);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    return;
  }
  const headings = {
    "v0.9.44": ["Player records in French and English", "Dossier du joueur en français et en anglais"],
    "v0.9.45": ["Translate a message to one player", "Traduire un message individuel"],
    "v0.9.46": ["Lake Balaton maps and previews", "Cartes et aperçus du lac Balaton"],
  }[version];
  for (const title of headings) {
    await expect(article.getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
  await expect(article).toContainText(version === "v0.9.46" ? "p261214scan01" : "PLAYER_EVIDENCE_ENABLED=false");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("matching release images serve English and the real lazy French catalog", async ({ page, context }) => {
  const login = await context.request.post("/api/login", {
    data: { username: "hotfix", password: "isolated-test-only" },
  });
  expect(login.status()).toBe(200);
  expect((await login.json()).result).toBe(true);
  expect((await (await context.request.get("/tag_version")).text()).trim()).toBe(version);
  const channel = await context.request.get(`/api/get_update_channel?frontend_version=${version}`);
  expect(channel.status()).toBe(200);
  const { result } = await channel.json();
  expect(result.status).toBe("ready");
  expect(result.source).toBe("bundled");
  expect(result.releases.find(entry => entry.current).tag_name).toBe(version);

  const manifestResponse = await context.request.get("/language-chunks.json");
  expect(manifestResponse.status()).toBe(200);
  const { fr: frenchChunk } = await manifestResponse.json();
  expect(frenchChunk).toMatch(/^assets\/fr-[\w-]+\.js$/);
  const asset = await context.request.get(`/${frenchChunk}`);
  expect(asset.status()).toBe(200);
  expect(asset.headers()["content-type"]).toMatch(/javascript/);

  await page.addInitScript(() => {
    if (!localStorage.getItem("crcon.language")) localStorage.setItem("crcon.language", "en");
  });
  await page.goto(`/updates?release=${version}`);
  await expectCatalog(page, "en");

  // Exercise the shipped language selector and dynamic import, not a document
  // attribute override or a dev-only import of the source catalog.
  const loadedFrench = page.waitForResponse(response => new URL(response.url()).pathname === `/${frenchChunk}`);
  await page.getByRole("button", { name: labels.en.language, exact: true }).click();
  await page.getByRole("menuitem", { name: "Français", exact: true }).click();
  expect((await loadedFrench).ok()).toBe(true);
  await expectCatalog(page, "fr");
  expect(await page.evaluate(() => localStorage.getItem("crcon.language"))).toBe("fr");

  // A saved French preference must also load correctly before the next mount.
  await page.reload();
  await expectCatalog(page, "fr");
});
