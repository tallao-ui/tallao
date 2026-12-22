#!/usr/bin/env node
// tallao-ux self-test: a page with one planted problem per check. Each check must find its
// problem and must not flag the clean twin next to it, or a clean report means nothing.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = await import("playwright-core");
const name = process.env.CI ? "chromium" : process.platform === "win32" ? "msedge" : "chrome";
const browser = await chromium.launch({ channel: name === "chromium" ? undefined : name, headless: true });
const context = await browser.newContext({ viewport: { width: 375, height: 700 }, reducedMotion: "reduce" });
await context.addInitScript(readFileSync(path.join(here, "checks.js"), "utf8"));
const page = await context.newPage();
await page.setContent(`<!doctype html><html><head><style>
  :root { --ta-text: 250 250 250; --ta-bg: 9 9 11; --ta-radius: 0.5rem; --ta-duration-base: 180ms; --ta-font-sans: "Arial", sans-serif; }
  body { margin: 0; font-family: Arial, sans-serif; color: rgb(var(--ta-text)); background: rgb(var(--ta-bg)); }
  .good { color: rgb(var(--ta-text) / 0.6); border-radius: var(--ta-radius); transition: opacity var(--ta-duration-base); }
  .bad-color { color: #ff8800; }
  .bad-radius { border-radius: 7px; }
  .bad-font { font-family: "Comic Sans MS"; }
  .wide { width: 600px; }
  .ghost { position: absolute; left: 340px; width: 200px; opacity: 0; }
  .tiny { width: 16px; height: 16px; padding: 0; }
  .ok { width: 48px; height: 48px; }
  .nofocus:focus { outline: none; }
  @keyframes spin { to { transform: rotate(1turn); } }
  .spin { animation: spin 1s linear infinite; }
  @keyframes fade { 50% { opacity: 0.4; } }
  .fade { animation: fade 2s ease-in-out infinite; }
  .box { width: 80px; overflow: hidden; white-space: nowrap; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style></head><body><div id="s">
  <p class="good">clean text</p>
  <p class="bad-color">orange text</p>
  <div class="bad-radius good">seven</div>
  <p class="bad-font">comic</p>
  <div class="wide">wide block</div>
  <span class="ghost">ghost chip</span>
  <button class="tiny">a</button><button class="tiny">b</button>
  <button class="ok">ok</button>
  <button class="nofocus">no ring</button>
  <div class="spin">spinning</div>
  <div class="fade">fading</div>
  <div class="box">a sentence much longer than eighty pixels</div>
  <span class="sr">screen reader text that is long on purpose</span>
</div></body></html>`);

const run = (fn, ...a) => page.evaluate(([f, rest]) => window.__ux[f]("#s", ...rest), [fn, a]);
const results = [];
const expect = (label, ok, detail) => results.push({ label, ok, detail });

const c = await run("conformance");
const off = c.offToken.map((o) => `${o.prop} ${o.value}`).join(" | ");
expect("raw colour found", /color rgb\(255, 136, 0\)/.test(off), off);
expect("raw radius found", /border-radius 7px/.test(off), off);
expect("off-kit font found", /Comic Sans/.test(off), off);
expect("token alpha colour accepted", !/rgba\(250, 250, 250, 0\.6\)/.test(off), off);

const t = await run("targets");
expect("crowded 16px buttons are errors", t.small.filter((s) => s.size === "16x16" && s.level === "error").length === 2, JSON.stringify(t.small));
expect("48px button passes", !t.small.some((s) => s.name === "ok"), "");

const o = await run("overflow");
expect("600px block overflows 375px", o.wide.some((w) => /wide/.test(w.at)), JSON.stringify(o.wide));
expect("invisible element that widens the page found", o.wide.some((w) => /ghost/.test(w.at) && w.hidden), JSON.stringify(o.wide));

await page.focus(".nofocus");
const f1 = await run("focusState");
await page.focus(".ok");
const f2 = await run("focusState");
expect("missing ring found", f1.inside && !f1.ring, JSON.stringify(f1));
expect("default ring accepted", f2.inside && f2.ring, JSON.stringify(f2));

const m = await run("motion");
expect("infinite animation under reduced motion found", m.running.some((a) => a.loops && /spin/.test(a.at)), JSON.stringify(m.running));
expect("a fade is not motion", !m.running.some((a) => /fade/.test(a.at)), JSON.stringify(m.running));

const cl = await run("clipped");
expect("cut-off text found", cl.some((x) => /box/.test(x.at)), JSON.stringify(cl));
expect("screen-reader text ignored", !cl.some((x) => /\.sr/.test(x.at)), JSON.stringify(cl));

await browser.close();
let failed = 0;
for (const r of results) {
  console.log(`${r.ok ? "ok  " : "FAIL"} ${r.label}${r.ok ? "" : `\n     ${r.detail}`}`);
  if (!r.ok) failed++;
}
console.log(`\n${results.length - failed}/${results.length} checks catch their planted problem`);
process.exit(failed ? 1 : 0);
