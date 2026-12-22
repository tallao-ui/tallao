#!/usr/bin/env node
// tallao-ux: opens tallao components or any page built on the kit in a real browser and measures
// them: axe (with contrast), values that are not --ta-* tokens, touch targets, sideways overflow at
// 320px, a visible focus ring on every Tab stop, animations under reduced motion, text cut off when
// it runs 40% longer (Spanish, Portuguese), and a screenshot compared with the last accepted one.
//
// The kit's docs (inside the tallao repository):
//   node ux/inspect.mjs                      every component demo
//   node ux/inspect.mjs button input dialog  some of them
//   --build                                  run `pnpm docs:build` first
// Any page (other tallao repositories, Kitsuden views, sites), as `tallao ux`:
//   tallao ux --url http://localhost:5173/ --url http://localhost:5173/settings --scope main
//   tallao ux --serve site --url / --url /how/      a static folder, served on 127.0.0.1
// Both:
//   --dir <folder>   where report, shots and baseline live (default ./ux)
//   --accept         save this run as the baseline       --json   print the report as JSON
//   --browser        msedge | chrome | chromium (default: Edge on Windows, Chrome elsewhere,
//                    Playwright's Chromium when CI is set)
//
// It writes <dir>/out/report.md, report.json and shots/. It exits 1 when a page has more errors
// than <dir>/baseline.json accepts, so CI fails when something gets worse, not on every known gap.
// Nothing is downloaded: playwright-core drives the installed browser.
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const args = process.argv.slice(2);
const VALUED = new Set(["--browser", "--url", "--scope", "--serve", "--dir"]);
const flag = (name) => args.includes(`--${name}`);
const options = (name) => args.flatMap((a, i) => (a === `--${name}` && args[i + 1] !== undefined ? [args[i + 1]] : []));
const option = (name) => options(name)[0];
const wanted = args.filter((a, i) => !a.startsWith("--") && !VALUED.has(args[i - 1]));
const urls = options("url");
const pageMode = urls.length > 0;

const dir = path.resolve(option("dir") ?? (pageMode ? "ux" : here));
const outDir = path.join(dir, "out");
const shotDir = path.join(outDir, "shots");
const baselineFile = path.join(dir, "baseline.json");
const baselineShots = path.join(dir, "baseline-shots");

// ---- a static server for one folder on 127.0.0.1, nothing else ----
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".vtt": "text/vtt" };
async function serve(folder) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let file = path.resolve(folder, "." + decodeURIComponent(url.pathname));
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
    // a single-page build (SvelteKit's adapter-static fallback): routes with no file get 200.html
    if (!existsSync(file) && !path.extname(url.pathname) && existsSync(path.join(folder, "200.html"))) file = path.join(folder, "200.html");
    if (!file.startsWith(folder + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

// ---- what to inspect: {name, url, scope, docs} ----
let server;
let targets;
if (pageMode) {
  const folder = option("serve") && path.resolve(option("serve"));
  if (folder && !existsSync(folder)) {
    console.error(`--serve ${option("serve")}: no such folder (build it first).`);
    process.exit(2);
  }
  let origin = "";
  if (folder) ({ server, origin } = await serve(folder));
  const scope = option("scope") ?? "body";
  const seen = new Map();
  targets = urls.map((u) => {
    const full = folder ? new URL(u, origin + "/").href : u;
    if (!/^https?:\/\//.test(full)) {
      console.error(`--url ${u}: give a full http(s) URL, or a path with --serve.`);
      process.exit(2);
    }
    const p = new URL(full);
    let name = (p.pathname + p.hash).replace(/^\/+|\/+$/g, "").replace(/[^\w-]+/g, "-") || "home";
    seen.set(name, (seen.get(name) ?? 0) + 1);
    if (seen.get(name) > 1) name += `-${seen.get(name)}`;
    return { name, url: full, scope };
  });
} else {
  const root = path.resolve(here, "..");
  const site = path.join(root, "site", "docs");
  if (!existsSync(path.join(root, "docs", "demos"))) {
    console.error("No docs/demos here: inside another project, pass --url (see --help in ux/inspect.mjs).");
    process.exit(2);
  }
  if (flag("build") || !existsSync(path.join(site, "index.html"))) {
    console.log("Building the docs (pnpm docs:build)…");
    execSync("pnpm docs:build", { cwd: root, stdio: "inherit" });
  }
  const all = readdirSync(path.join(root, "docs", "demos"))
    .filter((f) => f.endsWith(".svelte"))
    .map((f) => f.replace(/\.svelte$/, ""))
    .sort();
  const unknown = wanted.filter((w) => !all.includes(w));
  if (unknown.length) {
    console.error(`No demo for: ${unknown.join(", ")}. Demos live in docs/demos/.`);
    process.exit(2);
  }
  let origin;
  ({ server, origin } = await serve(site));
  targets = (wanted.length ? wanted : all).map((slug) => ({ name: slug, url: `${origin}/#/c/${slug}`, scope: "#preview .stage", docs: true }));
}

// ---- the browser ----
const { chromium } = await import("playwright-core");
const browserName = option("browser") ?? (process.env.CI ? "chromium" : process.platform === "win32" ? "msedge" : "chrome");
const launch = () => chromium.launch({ channel: browserName === "chromium" ? undefined : browserName, headless: true });
let browser;
try {
  browser = await launch();
} catch (e) {
  server?.close();
  console.error(`Could not start ${browserName}: ${String(e.message).split("\n")[0]}\nTry --browser chrome or --browser chromium (after \`npx playwright install chromium\`).`);
  process.exit(2);
}

const checks = readFileSync(path.join(here, "checks.js"), "utf8");
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

// One page per variant. The docs read theme and language from localStorage before painting; any
// other page gets data-tallao-theme on <html>, the kit's own switch.
async function open(target, { theme = "dark", lang = "en", width = 1280, height = 900, reduce = false, touch = false }) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: reduce ? "reduce" : "no-preference", deviceScaleFactor: 1, locale: lang === "es" ? "es-ES" : "en-US" });
  await context.addInitScript(
    ([t, l, docs]) => {
      try {
        if (docs) {
          localStorage.setItem("tallao-docs", JSON.stringify({ theme: t, accent: "lilac", lang: l }));
          localStorage.setItem("tallao-lang", l);
        } else if (t === "light") {
          const set = () => document.documentElement.setAttribute("data-tallao-theme", "light");
          set();
          addEventListener("DOMContentLoaded", set);
        }
      } catch {}
    },
    [theme, lang, !!target.docs],
  );
  await context.addInitScript(checks);
  // only the page's own origin: fonts or images from elsewhere would make runs differ
  const own = new URL(target.url).origin;
  await context.route((u) => u.origin !== own && !u.href.startsWith("data:") && !u.href.startsWith("blob:"), (route) => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  return { context, page, errors };
}

async function show(page, target) {
  await page.goto(target.url, { waitUntil: "load" });
  if (target.docs) await page.waitForSelector(`${target.scope}:not(.stage--center:has(> p.mono))`, { timeout: 15000 }).catch(() => {});
  else await page.waitForSelector(target.scope, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  return page.$(target.scope);
}

async function axe(page, scope) {
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async (sel) => {
    const r = await window.axe.run(document.querySelector(sel), { resultTypes: ["violations"], rules: { region: { enabled: false } } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => ({ at: n.target.join(" "), why: (n.any[0] ?? n.all[0] ?? n.none[0])?.message?.slice(0, 160) ?? "" })), count: v.nodes.length }));
  }, scope);
}

// Tab through the scope (at most 40 stops) and keep each stop that shows no ring.
async function focusWalk(page, scope) {
  await page.evaluate((sel) => {
    const s = document.querySelector(sel);
    const start = document.createElement("span");
    start.tabIndex = -1;
    start.id = "__ux-start";
    s.prepend(start);
    start.focus();
  }, scope);
  const seen = new Set();
  const bad = [];
  let stops = 0;
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const f = await page.evaluate((sel) => window.__ux.focusState(sel), scope);
    if (!f.inside) break;
    const key = `${f.at}|${f.name}`;
    if (seen.has(key)) break;
    seen.add(key);
    stops++;
    // No outline or shadow on the element: the ring may be drawn some other way (an SVG stroke,
    // ::after, a range thumb, a wrapper). Compare its box focused and blurred, pixel by pixel.
    if (!f.ring && !(await ringByPixels(page))) bad.push({ at: f.at, name: f.name, outline: f.outline });
  }
  await page.evaluate(() => document.getElementById("__ux-start")?.remove());
  return { stops, noRing: bad };
}

// Does focusing the active element change how it looks? Shot of its box (plus 6px) focused,
// then blurred, then focus is put back so the Tab walk goes on from it.
async function ringByPixels(page) {
  const box = await page.evaluate(() => {
    const el = document.activeElement;
    el.setAttribute("data-ux-focus", "");
    const r = el.getBoundingClientRect();
    return { x: Math.max(0, r.left - 6), y: Math.max(0, r.top - 6), width: r.width + 12, height: r.height + 12 };
  });
  if (box.width < 2 || box.height < 2) return false;
  // Wait out the ring's transition instead of animations: "disabled", which does not finish a
  // transition on a pseudo-element (the slider's thumb looked ringless). 300ms > --ta-duration-slow.
  await page.waitForTimeout(300);
  const focused = await page.screenshot({ clip: box, caret: "hide" });
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForTimeout(300);
  const blurred = await page.screenshot({ clip: box, caret: "hide" });
  await page.evaluate(() => {
    const el = document.querySelector("[data-ux-focus]");
    el.removeAttribute("data-ux-focus");
    el.focus({ focusVisible: true });
  });
  if (focused.equals(blurred)) return false;
  const d = await page.evaluate(
    async ([a, b]) => {
      const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = `data:image/png;base64,${s}`; });
      const [x, y] = await Promise.all([load(a), load(b)]);
      const read = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
      const p = read(x), q = read(y);
      let n = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 60) n++;
      return n;
    },
    [focused.toString("base64"), blurred.toString("base64")],
  );
  // a ring is a line around the thing: at least a few dozen clearly changed pixels
  return d >= 24;
}

// Pixel difference against the last accepted shot, computed in the page (no image library).
async function diffShot(page, file, png) {
  if (!existsSync(file)) return null;
  return page.evaluate(
    async ([a, b]) => {
      const load = (s) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `data:image/png;base64,${s}`; });
      const [x, y] = await Promise.all([load(a), load(b)]);
      if (x.width !== y.width || x.height !== y.height) return { changed: 1, size: `${x.width}x${x.height} → ${y.width}x${y.height}` };
      const read = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
      const p = read(x), q = read(y);
      let n = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++;
      return { changed: n / (p.length / 4) };
    },
    [readFileSync(file).toString("base64"), png.toString("base64")],
  );
}

const IMPACT = { critical: "error", serious: "error", moderate: "warn", minor: "warn" };
const run = (page, fn, scope) => page.evaluate(([f, sel]) => window.__ux[f](sel), [fn, scope]);

async function inspect(target) {
  const { scope } = target;
  const issues = [];
  const add = (level, check, variant, detail) => issues.push({ level, check, variant, ...detail });
  const pageErrors = new Set();
  let focusStops = 0;

  // 1. desktop, dark and light: axe (contrast included), tokens, focus, screenshot
  for (const theme of ["dark", "light"]) {
    const v = await open(target, { theme });
    const el = await show(v.page, target);
    if (!el) {
      add("error", "render", theme, { what: `nothing matches ${scope}` });
      v.errors.forEach((e) => pageErrors.add(e));
      await v.context.close();
      continue;
    }
    for (const a of await axe(v.page, scope))
      add(IMPACT[a.impact] ?? "warn", `axe:${a.id}`, theme, { what: a.help, count: a.count, where: a.nodes.map((n) => n.at).join(" · "), why: a.nodes[0]?.why });
    if (theme === "dark") {
      const c = await run(v.page, "conformance", scope);
      // a page that defines no --ta-* tokens is not built on the kit: nothing to conform to
      if (c.tokens === 0) add("warn", "token", theme, { what: "the page defines no --ta-* tokens (not built on tallao/tokens.css), so the token check was skipped" });
      else for (const o of c.offToken.slice(0, 10)) add("warn", "token", theme, { what: `${o.prop} ${o.value} is not a --ta-* value`, count: o.count, where: o.at });
      const f = await focusWalk(v.page, scope);
      focusStops = f.stops;
      for (const b of f.noRing) add("error", "focus", theme, { what: `no visible focus on "${b.name}"`, where: b.at });
    }
    const png = await el.screenshot({ animations: "disabled" });
    const d = await diffShot(v.page, path.join(baselineShots, `${target.name}.${theme}.png`), png);
    if (d && d.changed > 0.002) add("warn", "visual", theme, { what: d.size ? `size changed ${d.size}` : `${(d.changed * 100).toFixed(1)}% of pixels changed since the accepted shot` });
    writeFileSync(path.join(shotDir, `${target.name}.${theme}.png`), png);
    v.errors.forEach((e) => pageErrors.add(e));
    await v.context.close();
  }

  // 2. phone: 44px targets at 375px, then nothing wider than the screen at 320px
  {
    const v = await open(target, { width: 375, height: 812, touch: true });
    if (await show(v.page, target)) {
      const t = await run(v.page, "targets", scope);
      for (const s of t.small) add(s.level, "target", "phone", { what: `"${s.name}" is ${s.size}px${s.level === "error" ? `, ${s.nearest}px from the next one` : " (44px asked on touch)"}`, where: s.at });
      await v.page.setViewportSize({ width: 320, height: 720 });
      await v.page.waitForTimeout(150);
      const o = await run(v.page, "overflow", scope);
      for (const w of o.wide) add("error", "overflow", "320px", { what: `${w.hidden ? "invisible, but makes the page scroll sideways: " : ""}reaches ${w.right}px on a ${w.viewport}px screen (shots/${target.name}.320.png)`, where: w.at });
      if (o.wide.length) await v.page.screenshot({ path: path.join(shotDir, `${target.name}.320.png`), fullPage: false });
    }
    v.errors.forEach((e) => pageErrors.add(e));
    await v.context.close();
  }

  // 3. reduced motion: nothing may keep moving
  {
    const v = await open(target, { reduce: true });
    if (await show(v.page, target)) {
      await v.page.waitForTimeout(400);
      const m = await run(v.page, "motion", scope);
      for (const a of m.running) add(a.loops ? "error" : "warn", "motion", "reduced", { what: `${a.name} runs ${a.ms}ms${a.loops ? " in a loop" : ""} with reduced motion on`, where: a.at });
    }
    v.errors.forEach((e) => pageErrors.add(e));
    await v.context.close();
  }

  // 4. Spanish, plus 40% longer text: what gets cut off?
  {
    const v = await open(target, { lang: "es", width: 1024 });
    if (await show(v.page, target)) {
      await run(v.page, "expand", scope);
      await v.page.waitForTimeout(100);
      for (const c of await run(v.page, "clipped", scope)) add("warn", "long-text", "es+40%", { what: `text cut off (${c.lost}) with no ellipsis`, where: c.at });
    }
    v.errors.forEach((e) => pageErrors.add(e));
    await v.context.close();
  }

  for (const e of pageErrors) add("error", "console", "any", { what: e });
  return { name: target.name, url: target.docs ? undefined : target.url, focusStops, errors: issues.filter((i) => i.level === "error").length, warnings: issues.filter((i) => i.level === "warn").length, issues };
}

mkdirSync(shotDir, { recursive: true });
const results = [];
const started = Date.now();
for (const [i, target] of targets.entries()) {
  process.stdout.write(`[${i + 1}/${targets.length}] ${target.name}…`);
  try {
    let r;
    try {
      r = await inspect(target);
    } catch (e) {
      // a browser that crashed or was closed is not the page's fault: start a new one, try once more
      if (browser.isConnected()) throw e;
      process.stdout.write(" (browser restarted)");
      browser = await launch();
      r = await inspect(target);
    }
    results.push(r);
    process.stdout.write(` ${r.errors} errors, ${r.warnings} warnings\n`);
  } catch (e) {
    if (!browser.isConnected()) browser = await launch().catch(() => browser);
    results.push({ name: target.name, errors: 1, warnings: 0, issues: [{ level: "error", check: "inspector", variant: "any", what: String(e.message).split("\n")[0] }] });
    process.stdout.write(` inspector failed: ${String(e.message).split("\n")[0]}\n`);
  }
}
await browser.close().catch(() => {});
server?.close();

// ---- baseline: the accepted error count per page ----
const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8")) : {};
const worse = results.filter((r) => r.errors > (baseline[r.name] ?? 0));
if (flag("accept")) {
  const next = { ...baseline };
  for (const r of results) next[r.name] = r.errors;
  writeFileSync(baselineFile, JSON.stringify(Object.fromEntries(Object.entries(next).sort()), null, 2) + "\n");
  mkdirSync(baselineShots, { recursive: true });
  for (const r of results)
    for (const t of ["dark", "light"]) {
      const f = path.join(shotDir, `${r.name}.${t}.png`);
      if (existsSync(f)) writeFileSync(path.join(baselineShots, `${r.name}.${t}.png`), readFileSync(f));
    }
}

// ---- the report ----
const totals = results.reduce((a, r) => ({ e: a.e + r.errors, w: a.w + r.warnings }), { e: 0, w: 0 });
const byCheck = {};
for (const r of results) for (const i of r.issues) byCheck[i.check.split(":")[0]] = (byCheck[i.check.split(":")[0]] ?? 0) + 1;
const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const noun = pageMode ? "pages" : "components";
let md = `# tallao-ux report\n\n${new Date().toISOString().slice(0, 10)} · ${results.length} ${noun} · ${totals.e} errors · ${totals.w} warnings · ${Math.round((Date.now() - started) / 1000)} s\n\n`;
md += `Variants: desktop dark and light (axe with contrast, tokens, focus, screenshot), phone 375px (44px targets) and 320px (overflow), reduced motion, Spanish with text 40% longer.\n\n`;
md += `| Check | Issues |\n| --- | --- |\n${Object.entries(byCheck).sort((a, b) => b[1] - a[1]).map(([k, n]) => `| ${k} | ${n} |`).join("\n")}\n\n`;
if (worse.length) md += `**Worse than the baseline:** ${worse.map((r) => `${r.name} (${r.errors} > ${baseline[r.name] ?? 0})`).join(", ")}\n\n`;
md += `| ${pageMode ? "Page" : "Component"} | Errors | Warnings | Tab stops |\n| --- | --- | --- | --- |\n${results.map((r) => `| [${r.name}](#${r.name.toLowerCase()}) | ${r.errors} | ${r.warnings} | ${r.focusStops ?? "–"} |`).join("\n")}\n\n`;
for (const r of results) {
  if (!r.issues.length) continue;
  md += `## ${r.name}\n\n${r.url ? `${r.url}\n\n` : ""}| Level | Check | Variant | What | Where |\n| --- | --- | --- | --- | --- |\n`;
  for (const i of r.issues.sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1)))
    md += `| ${i.level} | ${cell(i.check)} | ${cell(i.variant)} | ${cell(i.what)}${i.count > 1 ? ` (×${i.count})` : ""}${i.why ? `: ${cell(i.why)}` : ""} | ${cell(i.where)} |\n`;
  md += "\n";
}
writeFileSync(path.join(outDir, "report.md"), md);
writeFileSync(path.join(outDir, "report.json"), JSON.stringify({ totals, results }, null, 2));
if (flag("json")) console.log(JSON.stringify({ totals, results }, null, 2));
const rel = path.relative(process.cwd(), path.join(outDir, "report.md")) || "report.md";
console.log(`\n${totals.e} errors, ${totals.w} warnings → ${rel}${flag("accept") ? " (accepted as the baseline)" : ""}`);
if (worse.length && !flag("accept")) {
  console.error(`Worse than ${path.relative(process.cwd(), baselineFile)}: ${worse.map((r) => r.name).join(", ")}`);
  process.exit(1);
}
