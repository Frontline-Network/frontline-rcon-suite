import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { createInstance } from "i18next";

async function importSource(relative) {
  const content = readFileSync(new URL(relative, import.meta.url), "utf8");
  return import(
    `data:text/javascript;base64,${Buffer.from(content).toString("base64")}`
  );
}

const { settingsPanelsDe: de, settingsPanelsEn: en } = await importSource(
  "../../i18n/locales/settings-panels.js"
);
const { leadershipResults, translateLeadershipResult } = await importSource(
  "./leadership-votes/result-copy.js"
);

const leaves = (object, prefix = "") =>
  Object.entries(object).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[`${prefix}${key}`, value]]
      : leaves(value, `${prefix}${key}.`)
  );

test("settings catalogs cover every key and preserve interpolation arguments", () => {
  const german = Object.fromEntries(leaves(de));
  const english = Object.fromEntries(leaves(en));
  assert.deepEqual(Object.keys(english).sort(), Object.keys(german).sort());
  assert.ok(Object.keys(english).length > 350);
  for (const [key, value] of Object.entries(german)) {
    assert.ok(english[key].trim(), key);
    assert.deepEqual(
      [...english[key].matchAll(/{{([^}]+)}}/g)].map((m) => m[1]).sort(),
      [...value.matchAll(/{{([^}]+)}}/g)].map((m) => m[1]).sort(),
      key
    );
  }
});

test("autobalancer counts distinguish one player or switch from several", async () => {
  const fr = JSON.parse(
    readFileSync(new URL("../../i18n/locales/fr-settings-panels-draft.json", import.meta.url), "utf8")
  );
  for (const [lng, catalog, players, switches] of [
    ["de", de, ["1 Spieler", "2 Spieler"], ["1 Wechsel nötig", "2 Wechsel nötig"]],
    ["en", en, ["1 player", "2 players"], ["1 switch needed", "2 switches needed"]],
    ["fr", fr, ["1 joueur", "2 joueurs"], ["1 changement nécessaire", "2 changements nécessaires"]],
  ]) {
    const i18n = createInstance();
    await i18n.init({ lng, fallbackLng: false, resources: { [lng]: { translation: catalog } } });
    for (const count of [1, 2]) {
      assert.equal(i18n.t("autobalancer.playerCount", { count }), players[count - 1]);
      assert.equal(i18n.t("autobalancer.switchesNeeded", { count }), switches[count - 1]);
    }
  }
});

test("all extracted autobalancer references have English translations", () => {
  const folder = new URL("./[configs]/", import.meta.url);
  for (const name of readdirSync(folder).filter((name) =>
    /^autobalancer-.*\.jsx$/.test(name)
  )) {
    const source = readFileSync(new URL(name, folder), "utf8");
    for (const match of source.matchAll(
      /settingsPanels\.autobalancer\.([a-zA-Z]+)["']/g
    )) {
      const key = match[1];
      if (typeof en.autobalancer[key] === "string") continue;
      for (const suffix of ["one", "other"]) {
        assert.equal(
          typeof en.autobalancer[`${key}_${suffix}`],
          "string",
          `${name}: ${key}_${suffix}`
        );
      }
    }
    assert.match(
      source,
      /useTranslation\(\)/,
      `${name} reacts to language changes`
    );
    assert.doesNotMatch(
      source,
      /(?:DateTimeFormat|NumberFormat|toLocale\w+)\("de-DE"/,
      name
    );
  }
});

test("known leadership outcomes are localized without rewriting arbitrary reports", () => {
  for (const [key, [german, english]] of Object.entries(leadershipResults)) {
    const raw = `${german} / ${english}`;
    assert.equal(translateLeadershipResult(raw, "en"), english, key);
    assert.equal(translateLeadershipResult(raw, "de"), german, key);
    assert.equal(translateLeadershipResult(raw, "en-GB"), english, key);
  }
  for (const raw of [
    undefined,
    null,
    "Unknown result",
    "Name / changed",
    "Squad gemeldet – Kommunikation prüfen",
  ])
    assert.equal(translateLeadershipResult(raw, "en"), raw);
});
