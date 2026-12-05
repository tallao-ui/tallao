// What the `tallao` command reads and writes in an app: the kit's exports and tokens, `doctor`,
// `swizzle` and `theme eject`. No dependencies; scripts/cli.mjs turns these into commands.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ENTRY_POINTS = ["", "motion", "code", "map", "sound"];
/** The lowest Svelte the kit supports (peerDependencies). */
export const MIN_SVELTE = [5, 29];

/** The kit's built library: `dist/` in the package, `src/lib/` in a clone that has not built it. */
export function libDir(root = ROOT) {
  return fs.existsSync(path.join(root, "dist", "index.js")) ? path.join(root, "dist") : path.join(root, "src", "lib");
}

/** A relative import as written (`../utils`, `./button.svelte`) to the file it names, or null. */
export function resolveRelative(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const c of [base, `${base}.js`, `${base}.ts`, `${base}.svelte`, `${base}.svelte.js`, `${base}.svelte.ts`, path.join(base, "index.js"), path.join(base, "index.ts")]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

const relativeImports = (source) => [...source.matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+)["']/g)].map((m) => m[1]);

/**
 * Every name an entry point exports (values and types), read from its declarations: `dist/<entry>/index.d.ts`
 * in the package, `src/lib/<entry>/index.ts` in a clone.
 */
export function exportsOf(entry = "", root = ROOT) {
  const lib = libDir(root);
  const dts = path.join(lib, entry, "index.d.ts");
  const ts = path.join(lib, entry, "index.ts");
  const first = fs.existsSync(dts) ? dts : ts;
  const names = new Set();
  const seen = new Set();
  const walk = (file) => {
    if (!file || seen.has(file)) return;
    seen.add(file);
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/export\s+\*\s+from\s+["']([^"']+)["']/g)) {
      if (!m[1].startsWith(".")) continue;
      const spec = m[1].replace(/\.js$/, "");
      const dts = file.endsWith(".d.ts") ? resolveRelative(file, `${spec}.d.ts`) ?? resolveRelative(file, `${spec}/index.d.ts`) : null;
      walk(dts ?? resolveRelative(file, spec));
    }
    for (const m of src.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
      for (const part of m[1].split(",")) {
        const p = part.trim().replace(/^type\s+/, "");
        if (!p) continue;
        const as = p.split(/\s+as\s+/);
        names.add((as[1] ?? as[0]).trim());
      }
    }
    for (const m of src.matchAll(/export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  };
  if (fs.existsSync(first)) walk(first);
  return names;
}

// ——— tokens ———

/** The `--ta-*` tokens with their dark and light values and the comment beside them. */
export function readTokens(root = ROOT) {
  const css = fs.readFileSync(path.join(libDir(root), "tokens.css"), "utf8");
  const tokens = new Map();
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (/motion/.test(selector)) continue;
    const theme = /light/.test(selector) ? "light" : "dark";
    for (const d of m[2].matchAll(/(--ta-[\w-]+)\s*:\s*([^;]+);[ \t]*(?:\/\*\s*([\s\S]*?)\s*\*\/)?/g)) {
      const t = tokens.get(d[1]) ?? { name: d[1], dark: null, light: null, note: "" };
      if (theme === "dark" && t.dark === null) t.dark = d[2].trim();
      if (theme === "light") t.light = d[2].trim();
      if (d[3] && !t.note) t.note = d[3].replace(/\s+/g, " ");
      tokens.set(d[1], t);
    }
  }
  return [...tokens.values()].map((t) => ({ ...t, light: t.light ?? t.dark }));
}

/** Copies tokens.css to `target` so the app can change it; returns the relative path written. */
export function ejectTheme(target, { cwd, force = false, root = ROOT }) {
  const file = path.resolve(cwd, target);
  if (!file.endsWith(".css")) return { error: ["E_USAGE", `Give a .css file to write the tokens to, not "${target}".`] };
  if (fs.existsSync(file) && !force) return { error: ["E_EXISTS", `${path.relative(cwd, file)} already exists. Pass --force to overwrite it.`] };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const css = fs.readFileSync(path.join(libDir(root), "tokens.css"), "utf8");
  fs.writeFileSync(file, `/* Ejected from tallao ${version(root)} by \`tallao theme eject\`: import this file instead of "tallao/tokens.css" and change the values. */\n${css}`);
  return { file: rel(cwd, file), tokens: readTokens(root).length };
}

// ——— swizzle ———

/**
 * Copies a component's source and every file it imports by relative path into `dir`, keeping
 * their layout, so the copy works without the package's internals being exported.
 */
export function swizzle(component, dir, { cwd, force = false, root = ROOT }) {
  const lib = libDir(root);
  const start = path.join(lib, component.file.replace(/^src\/lib\//, ""));
  const files = [];
  const queue = [start];
  const seen = new Set();
  while (queue.length) {
    const f = queue.shift();
    if (seen.has(f)) continue;
    seen.add(f);
    files.push(f);
    for (const spec of relativeImports(fs.readFileSync(f, "utf8"))) {
      const dep = resolveRelative(f, spec);
      if (dep && dep.startsWith(lib)) queue.push(dep);
    }
  }
  const out = path.resolve(cwd, dir);
  const targets = files.map((f) => path.join(out, path.relative(lib, f)));
  const clash = targets.find((t) => fs.existsSync(t));
  if (clash && !force) return { error: ["E_EXISTS", `${rel(cwd, clash)} already exists. Pass --force to overwrite the copy.`] };
  files.forEach((f, i) => {
    fs.mkdirSync(path.dirname(targets[i]), { recursive: true });
    let text = fs.readFileSync(f, "utf8");
    if (i === 0) text = `<!-- ${component.name}, copied from tallao ${version(root)} by \`tallao swizzle\`. It no longer updates with the package. -->\n${text}`;
    fs.writeFileSync(targets[i], text);
  });
  return { name: component.name, file: rel(cwd, targets[0]), files: targets.map((t) => rel(cwd, t)) };
}

// ——— doctor ———

const SOURCE_EXT = /\.(svelte|ts|js|mjs|tsx|jsx|astro|css)$/;

function* sourceFiles(dir, depth = 0) {
  if (depth > 12 || !fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".") || e.name === "dist" || e.name === "build") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* sourceFiles(p, depth + 1);
    else if (SOURCE_EXT.test(e.name)) yield p;
  }
}

// ——— motion ———

const LAYOUT_PROPS = /\b(width|height|top|left|right|bottom|inset|margin(?:-[a-z]+)*|padding(?:-[a-z]+)*)\b/;
const lineAt = (text, index) => text.slice(0, index).split("\n").length;

/** The CSS of a file: the whole of a .css file, the <style> blocks of a .svelte or .astro one (with where each starts). */
function cssParts(file, src) {
  if (file.endsWith(".css")) return [{ css: src, at: 0 }];
  if (!/\.(svelte|astro)$/.test(file)) return [];
  return [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => ({ css: m[1], at: m.index + m[0].indexOf(">") + 1 }));
}

/** `var(--x, 120ms)` and its nested fallbacks removed, so only literal values are left. */
function withoutVars(value) {
  let out = value;
  for (let i = 0; i < 5 && /var\(/.test(out); i++) out = out.replace(/var\([^()]*\)/g, "");
  return out;
}

/**
 * Whether a transition or animation value is timed by a literal: more than 1 ms (0.01ms is how
 * reduced motion switches things off) and not an endless loop (`infinite`: the period of an
 * ambient animation is not one of the UI's speeds).
 */
function rawDuration(value) {
  if (/\binfinite\b/.test(value)) return false;
  for (const m of value.matchAll(/(?:^|[\s,])(\d*\.?\d+)(ms|s)\b/g)) {
    if (Number(m[1]) * (m[2] === "s" ? 1000 : 1) > 1) return true;
  }
  return false;
}

/**
 * Motion that skips the kit's rules, in one file: `{ rule, line }` for
 * - "layout": a transition or a keyframe animation that moves width, height, top, left, a
 *   margin or a padding (layout every frame; animate transform and opacity instead);
 * - "duration": a transition or animation timed in raw ms or s instead of `--ta-duration-*`
 *   (it ignores the kit's speeds and reduced motion);
 * - "import": `svelte/transition` imported directly (tallao/motion has the same transitions on
 *   the kit's tokens, and they stand still under reduced motion).
 */
export function motionFindings(file, src) {
  const found = [];
  for (const { css, at } of cssParts(file, src)) {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
    for (const m of clean.matchAll(/(?:^|[;{\s])(transition(?:-property|-duration)?|animation(?:-duration)?)\s*:\s*([^;{}]+)/g)) {
      const line = lineAt(src, at + m.index + m[0].indexOf(m[1]));
      const value = withoutVars(m[2]);
      if (m[1].startsWith("transition") && m[1] !== "transition-duration" && LAYOUT_PROPS.test(value)) found.push({ rule: "layout", line });
      if (m[1] !== "transition-property" && rawDuration(value)) found.push({ rule: "duration", line });
    }
    for (const m of clean.matchAll(/@keyframes\s+[\w-]+\s*\{/g)) {
      let depth = 1;
      let i = m.index + m[0].length;
      while (i < clean.length && depth) depth += clean[i] === "{" ? 1 : clean[i] === "}" ? -1 : 0, i++;
      const body = clean.slice(m.index + m[0].length, i);
      const prop = body.match(/(?:^|[;{\s])(width|height|top|left|right|bottom|margin(?:-[a-z]+)*|padding(?:-[a-z]+)*)\s*:/);
      if (prop) found.push({ rule: "layout", line: lineAt(src, at + m.index + m[0].length + prop.index) });
    }
  }
  if (/\.(svelte|ts|js|mjs|tsx|jsx|astro)$/.test(file)) {
    for (const m of src.matchAll(/from\s*["']svelte\/transition["']/g)) found.push({ rule: "import", line: lineAt(src, m.index) });
  }
  return found;
}

/** The lowest major.minor a semver range allows (`^5.29.0` → [5, 29]), or null. */
export function lowestVersion(range) {
  const m = String(range ?? "").match(/(\d+)(?:\.(\d+|x|\*))?/);
  if (!m) return null;
  return [Number(m[1]), /^\d+$/.test(m[2] ?? "") ? Number(m[2]) : 0];
}

/**
 * Checks an app that uses the kit. Each check is `{ id, status: "pass" | "warn" | "fail", message }`;
 * `ok` is false when one fails. `blockVersion` reads the version the AGENTS.md block was written for.
 */
export function doctor(dir, { root = ROOT, blockVersion }) {
  const checks = [];
  const add = (id, status, message) => checks.push({ id, status, message });
  const pkgFile = path.join(dir, "package.json");
  if (!fs.existsSync(pkgFile)) {
    add("package", "fail", `No package.json in ${dir}: run doctor at the root of the app.`);
    return { ok: false, checks };
  }
  let pkg = {};
  try {
    pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
  } catch {
    add("package", "fail", "package.json is not valid JSON.");
    return { ok: false, checks };
  }
  const deps = { ...(pkg.devDependencies ?? {}), ...(pkg.dependencies ?? {}) };
  const kit = version(root);
  if (deps.tallao) add("installed", "pass", `tallao ${deps.tallao} is a dependency.`);
  else add("installed", "fail", "tallao is not in dependencies or devDependencies: pnpm add tallao.");

  const low = lowestVersion(deps.svelte);
  if (!deps.svelte) add("svelte", "fail", "svelte is not a dependency; the kit needs Svelte 5.29 or later.");
  else if (!low) add("svelte", "warn", `Could not read the Svelte range "${deps.svelte}"; the kit needs 5.29 or later.`);
  else if (low[0] < MIN_SVELTE[0] || (low[0] === MIN_SVELTE[0] && low[1] < MIN_SVELTE[1])) add("svelte", "fail", `svelte ${deps.svelte} allows versions below 5.29, which the kit needs.`);
  else add("svelte", "pass", `svelte ${deps.svelte}.`);

  const installedPkg = path.join(dir, "node_modules", "tallao", "package.json");
  if (fs.existsSync(installedPkg)) {
    const inst = JSON.parse(fs.readFileSync(installedPkg, "utf8")).version;
    if (inst !== kit) add("version", "warn", `node_modules has tallao ${inst} but this command is ${kit}: run the project's own (npx tallao) after installing.`);
  }

  const exported = Object.fromEntries(ENTRY_POINTS.map((e) => [e ? `tallao/${e}` : "tallao", exportsOf(e, root)]));
  let tokensCss = false;
  let baseCss = false;
  const unknown = [];
  const motion = { layout: [], duration: [], import: [] };
  const files = [...sourceFiles(path.join(dir, "src"))];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const { rule, line } of motionFindings(f, src)) motion[rule].push(`${rel(dir, f)}:${line}`);
    if (src.includes("tallao/tokens.css")) tokensCss = true;
    if (src.includes("tallao/base.css")) baseCss = true;
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](tallao(?:\/(?:motion|code|map|sound))?)["']/g)) {
      for (const part of m[1].split(",")) {
        const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0].trim();
        if (name && !exported[m[2]].has(name)) unknown.push(`${name} (${m[2]}, ${rel(dir, f)})`);
      }
    }
  }
  if (!files.length) add("css", "warn", "No source files under src/ to check.");
  else {
    add("tokens.css", tokensCss ? "pass" : "fail", tokensCss ? 'tallao/tokens.css is imported.' : 'Nothing under src/ imports "tallao/tokens.css": the components have no colours, sizes or motion without it. Import it once in the root layout.');
    add("base.css", baseCss ? "pass" : "warn", baseCss ? "tallao/base.css is imported." : 'Nothing under src/ imports "tallao/base.css" (base styles and the ta-* utility classes).');
  }
  if (unknown.length) add("imports", "fail", `Imported but not exported by the kit: ${unknown.slice(0, 10).join("; ")}${unknown.length > 10 ? ` and ${unknown.length - 10} more` : ""}. Check the name with npx tallao search.`);
  else if (files.length) add("imports", "pass", "Every name imported from tallao exists.");

  if (files.length) {
    const where = (list) => `${list.slice(0, 8).join(", ")}${list.length > 8 ? ` and ${list.length - 8} more` : ""}`;
    const MOTION = {
      layout: ["motion-layout", "No transition or animation moves width, height, top, left, a margin or a padding.", "A transition or animation moves layout (width, height, top, left, margin, padding), which lays out the page every frame; animate transform and opacity instead"],
      duration: ["motion-duration", "Transitions and animations are timed with the --ta-duration-* tokens.", "Timed in raw ms or s instead of var(--ta-duration-*), so it ignores the kit's speeds and reduced motion"],
      import: ["motion-import", 'Nothing imports "svelte/transition" directly.', 'Imports "svelte/transition" directly; tallao/motion has fade, slide, scaleIn and the rest on the kit\'s tokens, and they stand still under reduced motion'],
    };
    for (const [rule, [id, pass, warn]] of Object.entries(MOTION)) {
      if (motion[rule].length) add(id, "warn", `${warn}: ${where(motion[rule])}.`);
      else add(id, "pass", pass);
    }
  }

  const agents = path.join(dir, "AGENTS.md");
  const bv = fs.existsSync(agents) ? blockVersion(fs.readFileSync(agents, "utf8")) : null;
  if (!bv) add("agents", "warn", "No tallao block in AGENTS.md: run npx tallao init so coding agents know the kit's rules.");
  else if (bv !== kit) add("agents", "warn", `The AGENTS.md block is for tallao ${bv}; this is ${kit}: run npx tallao upgrade.`);
  else add("agents", "pass", `The AGENTS.md block is for tallao ${kit}.`);

  return { ok: !checks.some((c) => c.status === "fail"), checks };
}

export function version(root = ROOT) {
  return JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
}

/** The CHANGELOG headings of the versions after `from` up to the current one, newest first. */
export function changesSince(from, root = ROOT) {
  const file = path.join(root, "CHANGELOG.md");
  if (!fs.existsSync(file)) return [];
  const heads = [...fs.readFileSync(file, "utf8").matchAll(/^## (\d+\.\d+\.\d+)([^\n]*)$/gm)].map((m) => ({ version: m[1], title: `${m[1]}${m[2]}`.trim() }));
  const cmp = (a, b) => {
    const x = a.split(".").map(Number);
    const y = b.split(".").map(Number);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  };
  const to = version(root);
  return heads.filter((h) => (!from || cmp(h.version, from) > 0) && cmp(h.version, to) <= 0);
}

const rel = (cwd, file) => (path.relative(cwd, file) || file).split(path.sep).join("/");
