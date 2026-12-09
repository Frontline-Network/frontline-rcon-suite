import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { openDemoPage } from "./helpers.mjs";

const backend = process.env.BARRICADE_BROWSER_TEST_CONTAINER;
const direct = Boolean(process.env.BARRICADE_BROWSER_TEST_DSN);
test.skip(!backend && !direct, "requires disposable isolated API bridge");
const schema = `barricade_browser_${randomUUID().replaceAll("-", "")}`;
const script = fileURLToPath(new URL("../../scripts/barricade_browser_bridge.py", import.meta.url));
function invoke(action, input = "") {
  const command = direct ? process.env.BARRICADE_BROWSER_TEST_PYTHON || "python" : "docker";
  const args = direct ? [script, action] : ["exec", "-i", backend, "python", "/opt/barricade-browser-bridge.py", action];
  const output = execFileSync(command, args, {
    input, encoding: "utf8", timeout: 20000,
    env: { ...process.env, BARRICADE_BROWSER_TEST_SCHEMA: schema },
  });
  return JSON.parse(output.trim().split("\n").at(-1));
}

test("operator can inspect an interrupted send through the real API and PostgreSQL", async ({ page }) => {
  test.setTimeout(90_000);
  try {
    if (direct) invoke("init");
    const calls = [];
    await page.exposeFunction("barricadeFixtureRequest", (command, body) => {
      calls.push(command);
      const action = command === "get_barricade_scan_status" ? "status" : command.startsWith("get_") ? "get" : "post";
      return invoke(action, body || "");
    });
    await page.route("**/*", (route) => {
      const { hostname } = new URL(route.request().url());
      return ["127.0.0.1", "localhost"].includes(hostname) ? route.continue() : route.abort();
    });
    await page.addInitScript(() => localStorage.setItem("crcon.preview.highlights:v0.8.8:preview-user", JSON.stringify({ seen: true })));
    const main = await openDemoPage(page, "/records/blacklists/manage", { language: "en" });
    // Install after Mirage. Its in-memory XHR handlers otherwise consume these
    // calls before page.route can send them to the real Django endpoint fixture.
    await page.evaluate(() => {
      const original = window.fetch.bind(window);
      const commands = new Set(["get_barricade_scan_reviews", "get_barricade_scan_status", "resolve_barricade_scan_review"]);
      window.fetch = async (input, options = {}) => {
        const request = new Request(input instanceof Request ? input : new URL(String(input), location.href), options);
        const command = new URL(request.url).pathname.split("/").at(-1);
        if (!commands.has(command)) return original(input, options);
        const result = await window.barricadeFixtureRequest(command, request.method === "POST" ? await request.text() : "");
        return new Response(JSON.stringify(result.body), { status: result.status, headers: { "Content-Type": "application/json" } });
      };
    });
    await main.getByRole("button", { name: "Review Barricade scans", exact: true }).click();
    const panel = main.getByTestId("barricade-scan-review");
    await expect(panel.getByText("The scan may still be sending.", { exact: false })).toBeVisible({ timeout: 30_000 });
    await panel.getByRole("combobox", { name: "Decision" }).click();
    await expect(page.getByRole("option", { name: "Authorize another scan" })).toHaveCount(0);
    await page.getByRole("option", { name: "Check delivery state" }).click();
    await panel.getByLabel("Reason").fill("Synthetic interrupted delivery");
    await panel.getByRole("button", { name: "Save decision" }).click();
    await expect(panel.getByText("Confirmation is missing.", { exact: false })).toBeVisible({ timeout: 30_000 });
    expect(invoke("audit")).toEqual({ status: "review", decision: "recover", actor: "Operator" });
    expect(calls).toEqual(expect.arrayContaining(["get_barricade_scan_reviews", "get_barricade_scan_status", "resolve_barricade_scan_review"]));
  } finally {
    if (direct) invoke("cleanup");
  }
});
