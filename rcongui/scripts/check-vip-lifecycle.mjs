import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = new URL("../", import.meta.url);
const source = fs.readFileSync(new URL("src/pages/settings/broadcast-message/index.jsx", root), "utf8");
const selected = source.slice(source.indexOf("const VIP_LIFECYCLE_DEFAULT_MESSAGES ="), source.indexOf("let fakeCampaignConfig"));
const context = vm.createContext({});
vm.runInContext("const createCampaign = () => ({});\n" + selected + "\nthis.normalize = normalizeConfig;", context);
const paid = { enabled: true, message: "Custom paid renewal", translations: { en: "Custom paid renewal" }, min_session_minutes: 17 };
const future = { enabled: false, message: "Preserve future rules" };
const input = { enabled: true, messages: [], vip_lifecycle: { activity_model: true, invitation_cooldown_hours: 24,
  campaigns: { paid_active: paid, paid_expiring: paid, paid_expired: paid, future_notice: future } } };
const result = context.normalize(input);
assert.deepEqual(JSON.parse(JSON.stringify(result.vip_lifecycle.campaigns.paid_expiring)), {
  ...paid, min_players: 0, max_players: 100, pause_during_seeding: false,
});
assert.deepEqual(JSON.parse(JSON.stringify(result.vip_lifecycle.campaigns.future_notice)), future);
assert.equal(result.vip_lifecycle.invitation_cooldown_hours, 24);
for (const rule of ["paid_active", "paid_expiring", "paid_expired"]) {
  assert.equal(context.normalize({messages: []}).vip_lifecycle.campaigns[rule].enabled, false);
  assert.equal(result.vip_lifecycle.campaigns[rule].enabled, true);
}
const panel = fs.readFileSync(new URL("src/pages/settings/broadcast-message/VipLifecyclePanel.jsx", root), "utf8");
assert.ok(!panel.includes('value.activity_model && rule === "trial_active"'));
for (const locale of ["de", "en", "fr"]) {
  const text = fs.readFileSync(new URL("src/i18n/locales/" + (locale === "fr" ? "fr-campaigns" : locale) + ".js", root), "utf8");
  for (const rule of ["paid_active", "paid_expiring", "paid_expired"]) assert.ok(text.includes(rule + ":"));
}
console.log("Paid messages and unknown future fields survive the editor; new defaults remain disabled.");
const server = await createServer({ root: fileURLToPath(root), server: { middlewareMode: true }, logLevel: "error" });
try {
  for (const locale of ["de", "en", "fr"]) {
    const module = await server.ssrLoadModule("/src/i18n/locales/" + locale + ".js");
    const copy = module.default.settings.campaigns.vipLifecycle;
    for (const rule of ["paid_active", "paid_expiring", "paid_expired"]) {
      assert.ok(copy.rules[rule].title);
      assert.ok(copy.rules[rule].description);
    }
    assert.ok(copy.oncePerPaidPeriod);
  }
} finally {
  await server.close();
}
console.log("German, English and French catalogues execute with all purchased VIP labels.");
