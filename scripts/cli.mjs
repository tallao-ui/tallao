// The `tallao` command (bin/tallao.mjs runs `run`). Every command but `mcp` takes `--json`: one
// object on stdout, `{ apiVersion, type, ok, data, meta }`, or `{ apiVersion, type: "error", ok: false,
// error: { code, message }, meta }`, so an agent reads the answer without parsing prose.
// `tallao manifest --json` describes every command, option and response. Exit code 0 on success,
// 1 on an error (or a failed doctor check), 2 on a usage error. No dependencies.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_INPUT, callTool, closest, demoCode, find, findStarter, loadData, loadStarters, searchScored } from "./mcp-core.mjs";
import { changesSince, doctor, ejectTheme, readTokens, swizzle, version } from "./project.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_URL = "https://tallao-ui.github.io/tallao/docs/#/c/";
const SOURCE_URL = "https://github.com/tallao-ui/tallao/blob/main/";
export const API_VERSION = 1;
export const BLOCK_START = "<!-- tallao:start -->";
export const BLOCK_END = "<!-- tallao:end -->";
export const AGENTS = ["agents", "claude", "cursor", "gemini"];
export const DETAILS = ["brief", "compact", "full"];
const SKILL = path.join(".claude", "skills", "build-with-tallao", "SKILL.md");
const MCP_ENTRY = { command: "npx", args: ["-y", "tallao", "mcp"] };

export const ERROR_CODES = {
  E_USAGE: "The command, an argument or an option is missing or wrong (exit code 2).",
  E_TOO_LONG: `A name or query longer than ${MAX_INPUT} characters (exit code 2).`,
  E_UNKNOWN_COMPONENT: "No component or part has that name; the message lists the closest ones.",
  E_UNKNOWN_FAMILY: "No component family has that id or title.",
  E_UNKNOWN_STARTER: "No starter has that name.",
  E_EXISTS: "The file to write exists; pass --force to overwrite it.",
  E_NO_PROJECT: "No package.json in the directory; run the command at the root of the app.",
  E_BAD_JSON: "A settings file to update is not valid JSON; it was left untouched.",
  E_INTERNAL: "Anything else; the message says what.",
};

const detail = { name: "detail", value: "brief|compact|full", description: "How much to print: brief (names), compact (one line each), full (everything)." };
const json = { name: "json", description: "Print one JSON object (the envelope) instead of text." };

/** Every command, for `--help`, `manifest` and the MCP tools made from the commands. */
export const COMMANDS = [
  {
    name: "init",
    summary: "Write tallao's rules for coding agents into this project (AGENTS.md block, CLAUDE.md, Cursor and Gemini files, the build-with-tallao skill).",
    usage: "tallao init [--agent <list>] [--skill project|user|none] [--mcp] [--dry-run] [--force]",
    args: [],
    options: [
      { name: "agent", value: "agents,claude,cursor,gemini|all", description: "The agents to write for; by default the ones the project already uses. codex = agents." },
      { name: "skill", value: "project|user|none", description: "Where the build-with-tallao skill goes for Claude: this project's .claude/skills (default), ~/.claude/skills for every project, or nowhere." },
      { name: "mcp", description: "Also register the tallao MCP server in .mcp.json, .cursor/mcp.json or .gemini/settings.json." },
      { name: "dry-run", description: "List the files without writing them." },
      { name: "force", description: "Run without a package.json." },
      { name: "dir", value: "path", description: "The project's root (default: the current directory)." },
      json,
    ],
    writes: true,
    data: "{ agents: string[], dryRun: boolean, files: { file, action: create|update|unchanged }[] }",
  },
  {
    name: "build",
    summary: "Suggest how to build a screen from an idea: the starter to begin from and the components to use, with the commands to run next.",
    usage: 'tallao build "<idea>"',
    args: [{ name: "idea", required: true, description: 'What the screen is, in words: "a support chat with approvals".' }],
    options: [detail, json],
    mcp: "suggest_composition",
    data: "{ idea, starter: { name, title, why } | null, components: { name, purpose, why, inStarter }[], next: string[] }",
  },
  {
    name: "starter",
    summary: "List the starters (whole screens built only from the kit), or write one into the app.",
    usage: "tallao starter --list | tallao starter <name> <path> [--force]",
    args: [
      { name: "name", required: false, description: "agent, admin or dashboard." },
      { name: "path", required: false, description: "A .svelte file, or a directory that gets <Name>.svelte." },
    ],
    options: [{ name: "list", description: "List the starters." }, { name: "force", description: "Overwrite the file." }, detail, json],
    writes: true,
    data: "list: { name, title, description, keywords, file, components }[]; write: { name, file, components }",
  },
  {
    name: "component",
    summary: "A component's contract (import, usage, props, accessibility), or the list of components by family.",
    usage: "tallao component <Name> | tallao component --list [--family <id>]",
    args: [{ name: "name", required: false, description: "Component or part name, case-insensitive." }],
    options: [{ name: "list", description: "List the components by family." }, { name: "family", value: "id", description: "Only this family (with --list)." }, detail, json],
    data: "one: { name, slug, part, purpose, import, entry, docs, source, usage, props, parts, details } (fewer fields with --detail); list: { id, title, components }[]",
  },
  {
    name: "search",
    summary: "One search over components, their parts, starters and design tokens.",
    usage: "tallao search <words> [--kind component,starter,token] [--limit <n>]",
    args: [{ name: "query", required: true, description: 'Words: "date range", "toast", "accent".' }],
    options: [
      { name: "kind", value: "component,starter,token", description: "Only these kinds." },
      { name: "limit", value: "n", description: "At most n results (default 20)." },
      detail,
      json,
    ],
    mcp: "search",
    data: "{ kind: component|starter|token, name, purpose, ... }[]",
  },
  {
    name: "tokens",
    summary: "The --ta-* design tokens with their dark and light values; use them instead of raw colours, sizes and durations.",
    usage: "tallao tokens [<words>]",
    args: [{ name: "query", required: false, description: "Only tokens whose name or note holds these words." }],
    options: [detail, json],
    mcp: "list_tokens",
    data: "{ name, dark, light, note }[]",
  },
  {
    name: "doctor",
    summary: "Check the app: tallao and Svelte versions, tokens.css and base.css imported, every name imported from tallao exists, the AGENTS.md block is current. Exit code 1 when a check fails, for CI.",
    usage: "tallao doctor [--dir <path>]",
    args: [],
    options: [{ name: "dir", value: "path", description: "The project's root (default: the current directory)." }, json],
    mcp: "check_project",
    data: "{ ok: boolean, checks: { id, status: pass|warn|fail, message }[] }",
  },
  {
    name: "swizzle",
    summary: "Copy a component's source (and the kit files it imports) into the app to change it. The copy no longer updates with the package.",
    usage: "tallao swizzle <Name> [<dir>] [--force]",
    args: [
      { name: "name", required: true, description: "Component name." },
      { name: "dir", required: false, description: "Where the copy goes (default src/lib/tallao)." },
    ],
    options: [{ name: "force", description: "Overwrite an earlier copy." }, json],
    writes: true,
    data: "{ name, file, files }",
  },
  {
    name: "theme",
    summary: "The themes (dark, the default, and light), or eject tokens.css into the app to change its values.",
    usage: "tallao theme list | tallao theme eject [<file.css>] [--force]",
    args: [
      { name: "action", required: true, description: "list or eject." },
      { name: "path", required: false, description: "For eject: where the copy goes (default src/lib/tallao-tokens.css)." },
    ],
    options: [{ name: "force", description: "Overwrite the file." }, json],
    writes: true,
    data: "list: { name, how }[]; eject: { file, tokens }",
  },
  {
    name: "upgrade",
    summary: "After installing a new tallao: refresh the files init wrote (only those that exist) and list the CHANGELOG versions since the last refresh.",
    usage: "tallao upgrade [--dry-run]",
    args: [],
    options: [{ name: "dry-run", description: "List the files without writing them." }, { name: "dir", value: "path", description: "The project's root." }, json],
    writes: true,
    data: "{ from: string | null, to, files: { file, action }[], changes: { version, title }[] }",
  },
  {
    name: "manifest",
    summary: "This description of every command, option, response and error code, as data.",
    usage: "tallao manifest --json",
    args: [],
    options: [json],
    mcp: "cli_manifest",
    data: "{ name, version, apiVersion, envelope, errors, commands }",
  },
  {
    name: "ux",
    summary: "Measure pages built on the kit in a real browser: axe with contrast, values that are not --ta-* tokens, 44px touch targets, overflow at 320px, a focus ring on every Tab stop, motion under reduced motion, text 40% longer, and screenshots against the last accepted ones. Writes ux/out/report.md; exit code 1 when a page has more errors than ux/baseline.json accepts. Needs playwright-core and axe-core installed, and Edge, Chrome or Playwright's Chromium.",
    usage: "tallao ux --url <url> [--url <url>…] [--serve <folder>] [--scope <css>] [--dir <path>] [--accept] [--browser msedge|chrome|chromium]",
    args: [],
    options: [
      { name: "url", value: "url", description: "A page to inspect (repeat it); a path when --serve is given." },
      { name: "serve", value: "folder", description: "Serve this built folder on 127.0.0.1 and read --url paths from it." },
      { name: "scope", value: "css", description: "Inspect only what matches this selector (default body)." },
      { name: "dir", value: "path", description: "Where report, shots and baseline live (default ./ux)." },
      { name: "accept", description: "Save this run as the baseline." },
      { name: "browser", value: "name", description: "msedge, chrome or chromium (default: Edge on Windows, Chrome elsewhere, Chromium when CI is set)." },
    ],
    data: "ux/out/report.json: { totals: { e, w }, results: { name, url, focusStops, errors, warnings, issues }[] }",
  },
  {
    name: "mcp",
    summary: "Start the docs MCP server: on stdio, or over HTTP with --http.",
    usage: "tallao mcp [--http [port]] [--host <address>]",
    args: [],
    options: [
      { name: "http", value: "port", description: "Serve MCP over Streamable HTTP at http://<host>:<port>/mcp (default port 7341) instead of stdio." },
      { name: "host", value: "address", description: "The address to listen on (default 127.0.0.1)." },
    ],
    data: "JSON-RPC 2.0 (MCP)",
  },
];

export const help = (v) => {
  const lines = COMMANDS.map((c) => `  ${c.usage}\n      ${c.summary}`);
  return `tallao ${v}: Svelte 5 UI kit for generative interfaces

Usage:
${lines.join("\n")}
  tallao --version | --help

  --json      every command but mcp and ux: one JSON object on stdout ({ apiVersion, type, ok, data, meta })
  --detail    brief | compact | full, on build, starter, component, search and tokens

MCP client settings:
  { "mcpServers": { "tallao": { "command": "npx", "args": ["-y", "tallao", "mcp"] } } }
`;
};

class CliError extends Error {
  constructor(code, message, exit = 1) {
    super(message);
    this.code = code;
    this.exit = exit;
  }
}

const VALUE_OPTIONS = ["agent", "family", "dir", "detail", "kind", "limit", "skill", "host"];

/** Splits argv into positionals and flags; `--name value` for the options that take one. */
export function parseArgs(argv, withValue = VALUE_OPTIONS) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split("=", 2);
      if (withValue.includes(k)) {
        const v = inline ?? argv[++i];
        if (v === undefined || v.startsWith("--")) throw new CliError("E_USAGE", `--${k} needs a value`, 2);
        flags[k] = v;
      } else flags[k] = inline ?? true;
    } else if (a === "-h") flags.help = true;
    else if (a === "-v") flags.version = true;
    else pos.push(a);
  }
  return { pos, flags };
}

const tooLong = (field, s) => {
  if (String(s).length > MAX_INPUT) throw new CliError("E_TOO_LONG", `"${field}" is too long (${String(s).length} characters, at most ${MAX_INPUT}).`, 2);
};
const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// Lower case, no stop words, plurals made singular ("approvals" → "approval", not "class" → "clas").
const words = (s) =>
  String(s)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
const STOP = new Set(["a", "an", "and", "the", "with", "for", "of", "to", "in", "on", "my", "our", "that", "this", "page", "screen", "app", "view", "where", "which", "shows", "show", "some", "has", "have", "can"]);

// ——— components ———

/** A component's contract as data at a detail level: what `get_component` prints, without the prose. */
export function componentData(name, data, root = ROOT, level = "full") {
  const q = String(name ?? "").trim().toLowerCase();
  tooLong("name", q);
  const hit = q && find(q, data);
  if (!hit) throw new CliError("E_UNKNOWN_COMPONENT", `Unknown component "${name}". Closest: ${closest(q, data).join(", ")}.`);
  const { c, part } = hit;
  const names = [c.name, ...(c.parts ?? []).map((p) => p.name)];
  const brief = { name: c.name, part: part ? part.name : null, purpose: oneLine(c.purpose), import: `import { ${names.join(", ")} } from "${c.entry}";` };
  if (level === "brief") return brief;
  const propsShort = (ps) => (ps ?? []).map((p) => ({ name: p.name, type: p.type, optional: Boolean(p.optional), default: p.default ?? null }));
  if (level === "compact") return { ...brief, slug: c.slug, docs: `${DOCS_URL}${c.slug}`, props: propsShort(c.props), parts: (c.parts ?? []).map((p) => ({ name: p.name, props: propsShort(p.props) })) };
  return {
    ...brief,
    slug: c.slug,
    entry: c.entry,
    docs: `${DOCS_URL}${c.slug}`,
    source: `${SOURCE_URL}${c.file}`,
    usage: demoCode(c.slug, root) ?? c.example,
    props: c.props ?? [],
    parts: (c.parts ?? []).map((p) => ({ name: p.name, purpose: p.purpose, props: p.props ?? [] })),
    details: String(c.details ?? "").split(/\r?\n/).map((l) => l.trim()).join("\n").trim(),
  };
}

function componentText(d, level) {
  const out = [`${d.name} — ${d.purpose}`, d.import];
  if (level === "compact") {
    out.push(`Docs: ${d.docs}`, "Props:", ...d.props.map((p) => `  ${p.name}${p.optional ? "?" : ""}: ${p.type}${p.default ? ` = ${p.default}` : ""}`));
    for (const part of d.parts) out.push(`${part.name}:`, ...part.props.map((p) => `  ${p.name}${p.optional ? "?" : ""}: ${p.type}`));
  }
  return out.join("\n");
}

function listData(family, data) {
  const fam = String(family ?? "").trim().toLowerCase();
  tooLong("family", fam);
  let families = data.families;
  if (fam) {
    families = families.filter((f) => f.id.toLowerCase() === fam || f.title.toLowerCase() === fam);
    if (!families.length) throw new CliError("E_UNKNOWN_FAMILY", `Unknown family "${family}". Families: ${data.families.map((f) => f.id).join(", ")}.`);
  }
  return families.map((f) => ({
    id: f.id,
    title: f.title,
    components: f.items.map((s) => data.components[s]).filter(Boolean).map((c) => ({ name: c.name, slug: c.slug, purpose: oneLine(c.purpose) })),
  }));
}

// ——— search and build ———

/** One search over components, starters and tokens, best first. */
export function searchAll(query, { data, root = ROOT, kinds = ["component", "starter", "token"] }) {
  const q = String(query).trim().toLowerCase();
  const joined = q.replace(/[\s_-]+/g, "");
  const ws = words(q);
  const out = [];
  if (kinds.includes("component")) {
    for (const { c, score } of searchScored(q, data)) out.push({ kind: "component", name: c.name, slug: c.slug, purpose: oneLine(c.purpose), import: `import { ${c.name} } from "${c.entry}";`, score });
  }
  if (kinds.includes("starter")) {
    for (const s of loadStarters(root)) {
      const kw = s.keywords ?? [];
      let score = 0;
      if (s.name === q) score = 5;
      else if (ws.some((w) => kw.includes(w) || s.name.startsWith(w))) score = 3;
      else if (ws.length && ws.every((w) => `${s.title} ${s.description}`.toLowerCase().includes(w))) score = 2;
      if (score) out.push({ kind: "starter", name: s.name, purpose: s.title, description: s.description, components: s.components, score });
    }
  }
  if (kinds.includes("token")) {
    for (const t of readTokens(root)) {
      const name = t.name.toLowerCase();
      const bare = name.replace(/^--ta-/, "");
      let score = 0;
      if (name === q || bare === q || bare === joined) score = 5;
      else if (bare.startsWith(joined) || bare.includes(q) || bare.replace(/-/g, "").includes(joined)) score = 3;
      else if (ws.length && ws.every((w) => `${bare} ${t.note}`.toLowerCase().includes(w))) score = 2;
      if (score) out.push({ kind: "token", name: t.name, purpose: t.note || `dark ${t.dark}; light ${t.light}`, dark: t.dark, light: t.light, score });
    }
  }
  const order = { component: 0, starter: 1, token: 2 };
  return out.sort((a, b) => b.score - a.score || order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
}

const atLevel = (r, level) => {
  if (level === "brief") return { kind: r.kind, name: r.name };
  const { score, description, components, dark, light, import: imp, slug, ...compact } = r;
  if (level === "compact") return compact;
  return Object.fromEntries(Object.entries({ ...compact, slug, import: imp, description, components, dark, light }).filter(([, v]) => v !== undefined));
};

/**
 * From an idea in words to a plan: the starter whose keywords it hits most, and the components
 * whose names or purposes its words match, marked when the starter already has them.
 */
export function suggest(idea, { data, root = ROOT }) {
  const ws = words(idea);
  const starters = loadStarters(root)
    .map((s) => ({ s, hits: ws.filter((w) => (s.keywords ?? []).some((k) => k === w || (w.length > 3 && k.startsWith(w)))) }))
    .filter((x) => x.hits.length)
    .sort((a, b) => b.hits.length - a.hits.length);
  const best = starters[0] ?? null;
  const byName = new Map();
  // A word the starter already answers ("admin", "edit") only brings a component whose name starts
  // with it (chat → ChatThread), not one that merely contains it (edit → CodeEditor).
  const covered = new Set(best?.hits ?? []);
  for (const w of ws) {
    const hits = searchScored(w, data).filter((h) => h.score >= (covered.has(w) ? 4 : 2)).slice(0, 3);
    for (const { c, score } of hits) {
      const cur = byName.get(c.name) ?? { c, score: 0, why: new Set() };
      cur.score += score;
      cur.why.add(w);
      byName.set(c.name, cur);
    }
  }
  const inStarter = new Set(best?.s.components ?? []);
  const components = [...byName.values()]
    .sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name))
    .slice(0, 12)
    .map(({ c, why }) => ({ name: c.name, purpose: oneLine(c.purpose), why: `matches "${[...why].join('", "')}"`, inStarter: inStarter.has(c.name) }));
  const next = [];
  if (best) next.push(`npx tallao starter ${best.s.name} <path>`);
  for (const c of components.filter((x) => !x.inStarter).slice(0, 3)) next.push(`npx tallao component ${c.name}`);
  if (!best && !components.length) next.push("npx tallao component --list", "npx tallao starter --list");
  return {
    idea: String(idea),
    starter: best ? { name: best.s.name, title: best.s.title, why: `matches "${best.hits.join('", "')}"` } : null,
    components,
    next,
  };
}

function suggestText(s) {
  const out = [s.starter ? `Start from the "${s.starter.name}" starter (${s.starter.title}): ${s.starter.why}.` : "No starter fits; compose from the components below."];
  if (s.components.length) {
    out.push("", "Components:");
    for (const c of s.components) out.push(`  ${c.name}${c.inStarter ? " (in the starter)" : ""} — ${c.purpose}`);
  }
  out.push("", "Next:", ...s.next.map((n) => `  ${n}`));
  return out.join("\n");
}

// ——— starters ———

/** Writes starter `name` at `target` (a file, or a directory that gets `<Name>.svelte`). */
export function writeStarter(name, target, { cwd, force = false, root = ROOT }) {
  tooLong("name", String(name));
  const st = findStarter(name, root);
  if (!st) throw new CliError("E_UNKNOWN_STARTER", `Unknown starter "${name}". Starters: ${loadStarters(root).map((s) => s.name).join(", ")}.`);
  let file = path.resolve(cwd, target);
  if ((fs.existsSync(file) && fs.statSync(file).isDirectory()) || /[\\/]$/.test(target)) {
    file = path.join(file, `${st.name[0].toUpperCase()}${st.name.slice(1)}.svelte`);
  }
  if (!file.endsWith(".svelte")) throw new CliError("E_USAGE", `The starter is a Svelte component: give a .svelte file or a directory, not "${target}".`, 2);
  if (fs.existsSync(file) && !force) throw new CliError("E_EXISTS", `${path.relative(cwd, file) || file} already exists. Pass --force to overwrite it.`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, st.code);
  return { name: st.name, file: path.relative(cwd, file).split(path.sep).join("/"), components: st.components };
}

// ——— init and upgrade ———

/** The block `init` writes: the rules, the commands, and the component names by family. */
export function agentBlock(data, root = ROOT) {
  const starters = loadStarters(root);
  const families = data.families.map((f) => {
    const names = f.items.map((s) => data.components[s]?.name).filter(Boolean);
    return `- ${f.title}: ${names.join(", ")}`;
  });
  return [
    BLOCK_START,
    `## UI kit: tallao ${version(root)}`,
    "",
    "This app builds its screens with tallao (Svelte 5). Written by `npx tallao init`: `npx tallao upgrade`",
    "refreshes this block after an update; write your own notes outside it.",
    "",
    '- Import "tallao/tokens.css" and "tallao/base.css" once, in the root layout. Components and `toast` come',
    '  from "tallao", transitions from "tallao/motion".',
    `- For a whole screen, start from a starter (${starters.map((s) => s.name).join(", ")}): \`npx tallao build "<idea>"\` says which`,
    "  one and which components, `npx tallao starter <name> <path>` writes it. Keep its order of pieces and who owns",
    "  which state; change the data.",
    "- Before you use a component, read its contract: `npx tallao component <Name>` (or the tallao MCP tool",
    "  `get_component`). Use only the props it lists: never invent props, variants or snippets.",
    '- Do not hand-roll what the kit has: `npx tallao search "<need>"` first. No loose `<div>` layouts where',
    "  Card, DashboardGrid, AppShell, SplitPane or a form Field does the job.",
    "- Style with the `--ta-*` tokens (`npx tallao tokens`), never raw colours, sizes or durations, and no",
    "  `style=` attributes with fixed values. The kit honours reduced motion: do not add your own `matchMedia`",
    "  check or raw `svelte/transition` functions.",
    "- The kit's own texts are English; `setLabels(es)` in the root component switches them to Spanish.",
    "- Before you finish: `npx tallao doctor` (it fails on a name the kit does not export), then measure the pages",
    "  you touched in a browser: `npx tallao ux --url <page>` (or `--serve build --url /<path>` after a build;",
    "  needs `playwright-core` and `axe-core` as dev dependencies). Fix every error in `ux/out/report.md`.",
    "- Everything in one read: node_modules/tallao/llms.txt.",
    "",
    "Components by family:",
    ...families,
    BLOCK_END,
  ].join("\n");
}

/** The version a tallao block in `text` was written for, or null. */
export function blockVersion(text) {
  const a = String(text ?? "").indexOf(BLOCK_START);
  if (a < 0) return null;
  const m = String(text).slice(a).match(/## UI kit: tallao (\S+)/);
  return m ? m[1] : null;
}

/** `text` with the tallao block replaced, or appended when it has none. */
export function upsertBlock(text, block) {
  const s = text.replace(/\r\n/g, "\n");
  const a = s.indexOf(BLOCK_START);
  const b = s.indexOf(BLOCK_END);
  if (a >= 0 && b > a) return s.slice(0, a) + block + s.slice(b + BLOCK_END.length);
  if (!s.trim()) return block + "\n";
  return s.replace(/\n*$/, "\n\n") + block + "\n";
}

/** Adds the tallao server to an MCP settings file's `mcpServers`, keeping everything else. */
export function upsertMcp(text, file) {
  let parsed = {};
  if (text.trim()) {
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new CliError("E_BAD_JSON", `${file} is not valid JSON: fix it, or add the server by hand: "tallao": ${JSON.stringify(MCP_ENTRY)}`);
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new CliError("E_BAD_JSON", `${file} is not a JSON object.`);
  parsed.mcpServers = { ...(parsed.mcpServers ?? {}), tallao: MCP_ENTRY };
  return JSON.stringify(parsed, null, 2) + "\n";
}

/** The agents this project already uses: AGENTS.md always, the others when their files exist. */
export function detectAgents(dir) {
  const has = (p) => fs.existsSync(path.join(dir, p));
  return AGENTS.filter((a) => a === "agents" || (a === "claude" && (has("CLAUDE.md") || has(".claude"))) || (a === "cursor" && has(".cursor")) || (a === "gemini" && (has("GEMINI.md") || has(".gemini"))));
}

/**
 * The files `init` writes, as [{ file, abs, action, text }] (`file` relative to `dir`, or under `~`
 * for the user skill). Pure apart from reading the current files; `action` is "create", "update"
 * or "unchanged".
 */
export function planInit(dir, { agents, mcp = false, skill = "project", home = os.homedir(), data, root = ROOT }) {
  const block = agentBlock(data, root);
  const plan = [];
  const readAbs = (abs) => (fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null);
  const read = (rel) => readAbs(path.join(dir, rel));
  const putAbs = (abs, shown, next) => {
    const cur = readAbs(abs);
    const same = cur !== null && cur.replace(/\r\n/g, "\n") === next;
    plan.push({ file: shown, abs, action: cur === null ? "create" : same ? "unchanged" : "update", text: next });
  };
  const put = (rel, next) => putAbs(path.join(dir, rel), rel.split(path.sep).join("/"), next);
  // A file that imports AGENTS.md (`@AGENTS.md`) already gets the block through it.
  const importsAgents = (t) => /^@(\.\/)?AGENTS\.md\s*$/m.test(t ?? "");
  const skillText = fs.readFileSync(path.join(root, SKILL), "utf8").replace(/\r\n/g, "\n");

  put("AGENTS.md", upsertBlock(read("AGENTS.md") ?? "", block));
  if (agents.includes("claude")) {
    const cur = read("CLAUDE.md");
    if (cur === null) put("CLAUDE.md", "@AGENTS.md\n");
    else if (!importsAgents(cur)) put("CLAUDE.md", upsertBlock(cur, block));
    if (skill === "project") put(SKILL, skillText);
    else if (skill === "user") putAbs(path.join(home, SKILL), `~/${SKILL.split(path.sep).join("/")}`, skillText);
    if (mcp) put(".mcp.json", upsertMcp(read(".mcp.json") ?? "", ".mcp.json"));
  }
  if (agents.includes("cursor")) {
    const body = block.replace(BLOCK_START + "\n", "").replace("\n" + BLOCK_END, "");
    put(path.join(".cursor", "rules", "tallao.mdc"), `---\ndescription: Build Svelte screens with the tallao UI kit\nglobs: "**/*.svelte"\nalwaysApply: false\n---\n\n${body}\n`);
    if (mcp) put(path.join(".cursor", "mcp.json"), upsertMcp(read(path.join(".cursor", "mcp.json")) ?? "", ".cursor/mcp.json"));
  }
  if (agents.includes("gemini")) {
    const cur = read("GEMINI.md");
    if (!importsAgents(cur)) put("GEMINI.md", upsertBlock(cur ?? "", block));
    if (mcp) put(path.join(".gemini", "settings.json"), upsertMcp(read(path.join(".gemini", "settings.json")) ?? "", ".gemini/settings.json"));
  }
  return plan;
}

function parseAgents(value, dir) {
  if (value === undefined) return detectAgents(dir);
  const list = String(value).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const out = list.includes("all") ? [...AGENTS] : list.map((a) => (a === "codex" ? "agents" : a));
  const bad = out.filter((a) => !AGENTS.includes(a));
  if (bad.length) throw new CliError("E_USAGE", `Unknown agent "${bad[0]}". Agents: ${AGENTS.join(", ")}, codex (= agents) or all.`, 2);
  return [...new Set(["agents", ...out])];
}

function writePlan(plan, dryRun) {
  if (dryRun) return;
  for (const p of plan) {
    if (p.action === "unchanged") continue;
    fs.mkdirSync(path.dirname(p.abs), { recursive: true });
    fs.writeFileSync(p.abs, p.text);
  }
}

function projectDir(io, flags) {
  const dir = path.resolve(io.cwd, typeof flags.dir === "string" ? flags.dir : ".");
  if (!fs.existsSync(path.join(dir, "package.json")) && !flags.force) {
    throw new CliError("E_NO_PROJECT", `No package.json in ${dir}: run it at the root of the app (or pass --force).`);
  }
  return dir;
}

// ——— run ———

/**
 * Runs one command. `io` carries `cwd`, `out` and `err` (functions that take a string) and
 * optionally `root` (the package), `data` (components.json) and `home` (for `--skill user`).
 * Returns the exit code; `mcp` is handled by bin/tallao.mjs.
 */
export function run(argv, io) {
  const root = io.root ?? ROOT;
  const v = version(root);
  let asJson = argv.includes("--json");
  const [cmd, ...rest] = argv;
  const meta = { tallao: v, command: cmd ?? null };
  const ok = (type, data, textOut, exit = 0) => {
    if (asJson) io.out(JSON.stringify({ apiVersion: API_VERSION, type, ok: true, data, meta }, null, 2) + "\n");
    else io.out(textOut.endsWith("\n") ? textOut : textOut + "\n");
    return exit;
  };
  try {
    const { pos, flags } = parseArgs(rest);
    asJson = Boolean(flags.json);
    const level = flags.detail ?? null;
    if (level !== null && !DETAILS.includes(level)) throw new CliError("E_USAGE", `--detail is ${DETAILS.join(", ")}, not "${level}".`, 2);
    const data = () => io.data ?? (io.data = loadData(root));
    const text = (r) => {
      if (r.isError) throw new CliError("E_INTERNAL", r.content[0].text);
      return r.content[0].text;
    };
    switch (cmd) {
      case undefined:
      case "help":
      case "--help":
      case "-h":
        io.out(help(v));
        return 0;
      case "--version":
      case "-v":
        return ok("version", { version: v }, v);
      case "manifest": {
        const m = {
          name: "tallao",
          version: v,
          apiVersion: API_VERSION,
          envelope: {
            ok: "{ apiVersion, type: <command>[.<action>], ok: true, data, meta: { tallao, command } }",
            error: "{ apiVersion, type: 'error', ok: false, error: { code, message }, meta }",
            exitCodes: { 0: "success", 1: "an error, or doctor found a failing check", 2: "a usage error" },
          },
          errors: ERROR_CODES,
          commands: COMMANDS,
        };
        return ok("manifest", m, COMMANDS.map((c) => `${c.usage}\n    ${c.summary}${c.mcp ? `\n    MCP tool: ${c.mcp}` : ""}`).join("\n"));
      }
      case "search": {
        const q = pos.join(" ").trim();
        if (!q) throw new CliError("E_USAGE", 'Give what you need: tallao search "date range"', 2);
        tooLong("query", q);
        const kinds = typeof flags.kind === "string" ? flags.kind.split(",").map((k) => k.trim()) : undefined;
        if (kinds?.some((k) => !["component", "starter", "token"].includes(k))) throw new CliError("E_USAGE", "--kind takes component, starter and token.", 2);
        const limit = flags.limit === undefined ? 20 : Number(flags.limit);
        if (!Number.isInteger(limit) || limit < 1) throw new CliError("E_USAGE", "--limit is a whole number above 0.", 2);
        const all = searchAll(q, { data: data(), root, kinds });
        const lv = level ?? "compact";
        const hits = all.slice(0, limit).map((r) => atLevel(r, lv));
        const lines = hits.map((r) => (lv === "brief" ? `${r.name} (${r.kind})` : `${r.name}${r.kind === "component" ? "" : ` [${r.kind}]`} — ${r.purpose}`));
        if (!lines.length) lines.push(`Nothing matches "${q}". Try other words, or tallao component --list.`);
        else if (all.length > limit) lines.push(`${all.length - limit} more; raise --limit or refine the words.`);
        return ok("search", hits, lines.join("\n"));
      }
      case "build": {
        const idea = pos.join(" ").trim();
        if (!idea) throw new CliError("E_USAGE", 'Describe the screen: tallao build "a support chat with approvals"', 2);
        tooLong("idea", idea);
        const s = suggest(idea, { data: data(), root });
        if (level === "brief") s.components = s.components.map(({ name, inStarter }) => ({ name, inStarter }));
        return ok("build", s, suggestText(s));
      }
      case "component": {
        if (flags.list) {
          const fams = listData(flags.family, data());
          const lv = level ?? "compact";
          if (lv === "brief") {
            const short = fams.map((f) => ({ id: f.id, title: f.title, components: f.components.map((c) => c.name) }));
            return ok("component.list", short, short.map((f) => `${f.title}: ${f.components.join(", ")}`).join("\n"));
          }
          return ok("component.list", fams, text(callTool("list_components", flags.family ? { family: flags.family } : {}, data(), root)));
        }
        if (!pos[0]) throw new CliError("E_USAGE", "Give a component name: tallao component Button (or --list)", 2);
        const lv = level ?? "full";
        const c = componentData(pos[0], data(), root, lv);
        return ok("component", c, lv === "full" ? text(callTool("get_component", { name: pos[0] }, data(), root)) : componentText(c, lv));
      }
      case "starter": {
        if (flags.list || !pos.length) {
          const lv = level ?? "compact";
          const list = loadStarters(root).map((s) => (lv === "brief" ? { name: s.name, title: s.title } : lv === "compact" ? { name: s.name, title: s.title, description: s.description } : s));
          return ok("starter.list", list, lv === "brief" ? list.map((s) => `${s.name} — ${s.title}`).join("\n") : text(callTool("list_starters", {}, data(), root)));
        }
        if (!pos[1]) throw new CliError("E_USAGE", `Give where to write it: tallao starter ${pos[0]} src/routes/+page.svelte`, 2);
        const r = writeStarter(pos[0], pos[1], { cwd: io.cwd, force: Boolean(flags.force), root });
        return ok("starter.write", r, `Wrote ${r.file} (starter "${r.name}": ${r.components.length} components). Your root layout must import "tallao/tokens.css" and "tallao/base.css".`);
      }
      case "tokens": {
        const q = pos.join(" ").trim().toLowerCase();
        tooLong("query", q);
        let list = readTokens(root);
        if (q) {
          const names = new Set(searchAll(q, { data: data(), root, kinds: ["token"] }).map((t) => t.name));
          list = list.filter((t) => names.has(t.name));
        }
        const lv = level ?? "compact";
        const shaped = lv === "brief" ? list.map((t) => ({ name: t.name })) : list;
        const lines = list.map((t) => (lv === "brief" ? t.name : `${t.name}: ${t.dark}${t.light !== t.dark ? ` (light: ${t.light})` : ""}${t.note ? ` — ${t.note}` : ""}`));
        if (!lines.length) lines.push(`No token matches "${q}".`);
        else if (lv !== "brief") lines.push("", "Colours are RGB channels: rgb(var(--ta-accent)) or rgb(var(--ta-accent) / 0.5).");
        return ok("tokens", shaped, lines.join("\n"));
      }
      case "doctor": {
        const dir = path.resolve(io.cwd, typeof flags.dir === "string" ? flags.dir : ".");
        const r = doctor(dir, { root, blockVersion });
        const mark = { pass: "ok  ", warn: "warn", fail: "FAIL" };
        const lines = r.checks.map((c) => `${mark[c.status]}  ${c.message}`);
        lines.push("", r.ok ? "No check failed." : "Some checks failed.");
        return ok("doctor", r, lines.join("\n"), r.ok ? 0 : 1);
      }
      case "swizzle": {
        if (!pos[0]) throw new CliError("E_USAGE", "Give a component name: tallao swizzle Button [src/lib/tallao]", 2);
        const c = componentData(pos[0], data(), root, "brief");
        const hit = find(c.name.toLowerCase(), data());
        const r = swizzle({ name: hit.c.name, file: hit.c.file }, pos[1] ?? "src/lib/tallao", { cwd: io.cwd, force: Boolean(flags.force), root });
        if (r.error) throw new CliError(r.error[0], r.error[1]);
        return ok("swizzle", r, `Copied ${r.name} to ${r.file} (${r.files.length} files). Import it from there instead of "tallao"; it no longer updates with the package.`);
      }
      case "theme": {
        const action = pos[0];
        if (action === "list" || !action) {
          const themes = [
            { name: "dark", how: "The default; nothing to set." },
            { name: "light", how: 'data-tallao-theme="light" on <html>; ThemeToggle switches it for the person.' },
          ];
          return ok("theme.list", themes, themes.map((t) => `${t.name} — ${t.how}`).concat("", "Change the values: tallao theme eject; read them: tallao tokens.").join("\n"));
        }
        if (action !== "eject") throw new CliError("E_USAGE", `theme takes list or eject, not "${action}".`, 2);
        const r = ejectTheme(pos[1] ?? "src/lib/tallao-tokens.css", { cwd: io.cwd, force: Boolean(flags.force), root });
        if (r.error) throw new CliError(r.error[0], r.error[1], r.error[0] === "E_USAGE" ? 2 : 1);
        return ok("theme.eject", r, `Wrote ${r.file} (${r.tokens} tokens). Import it instead of "tallao/tokens.css", then change the values.`);
      }
      case "init": {
        const dir = projectDir(io, flags);
        const agents = parseAgents(flags.agent, dir);
        const skill = flags.skill ?? "project";
        if (!["project", "user", "none"].includes(skill)) throw new CliError("E_USAGE", `--skill is project, user or none, not "${skill}".`, 2);
        const plan = planInit(dir, { agents, mcp: Boolean(flags.mcp), skill, home: io.home, data: data(), root });
        writePlan(plan, Boolean(flags["dry-run"]));
        const files = plan.map(({ file, action }) => ({ file, action }));
        const lines = files.map((f) => `${flags["dry-run"] ? "would " : ""}${f.action.padEnd(9)} ${f.file}`);
        if (!flags.mcp) lines.push("", "Add --mcp to also register the tallao MCP server for these agents (Codex: add it to ~/.codex/config.toml yourself).");
        return ok("init", { agents, dryRun: Boolean(flags["dry-run"]), files }, `tallao init (${agents.join(", ")})\n\n${lines.join("\n")}`);
      }
      case "upgrade": {
        const dir = projectDir(io, flags);
        const read = (rel) => (fs.existsSync(path.join(dir, rel)) ? fs.readFileSync(path.join(dir, rel), "utf8") : "");
        const from = blockVersion(read("AGENTS.md"));
        const agents = ["agents"];
        if (blockVersion(read("CLAUDE.md")) || fs.existsSync(path.join(dir, SKILL))) agents.push("claude");
        if (fs.existsSync(path.join(dir, ".cursor", "rules", "tallao.mdc"))) agents.push("cursor");
        if (blockVersion(read("GEMINI.md"))) agents.push("gemini");
        const skill = fs.existsSync(path.join(dir, SKILL)) ? "project" : "none";
        // Only what init wrote before: never a file that is not there yet.
        const plan = planInit(dir, { agents, skill, home: io.home, data: data(), root }).filter((p) => p.action !== "create" && !(p.file === "CLAUDE.md" && !blockVersion(read("CLAUDE.md"))));
        writePlan(plan, Boolean(flags["dry-run"]));
        const changes = changesSince(from, root);
        const files = plan.map(({ file, action }) => ({ file, action }));
        const lines = [`tallao ${from ?? "(no block yet)"} → ${v}`, "", ...files.map((f) => `${flags["dry-run"] ? "would " : ""}${f.action.padEnd(9)} ${f.file}`)];
        if (!files.length) lines.push("Nothing to refresh: run tallao init first.");
        if (changes.length) lines.push("", "Read in node_modules/tallao/CHANGELOG.md:", ...changes.map((c) => `  ${c.title}`));
        return ok("upgrade", { from, to: v, dryRun: Boolean(flags["dry-run"]), files, changes }, lines.join("\n"));
      }
      case "mcp":
      case "ux":
        throw new CliError("E_USAGE", `tallao ${cmd} runs from bin/tallao.mjs.`, 2);
      default:
        throw new CliError("E_USAGE", `Unknown command "${cmd}". Run tallao --help.`, 2);
    }
  } catch (e) {
    const err = e instanceof CliError ? e : new CliError("E_INTERNAL", e instanceof Error ? e.message : String(e));
    if (asJson) io.out(JSON.stringify({ apiVersion: API_VERSION, type: "error", ok: false, error: { code: err.code, message: err.message }, meta }, null, 2) + "\n");
    else io.err(`tallao: ${err.message}\n${err.exit === 2 ? "\n" + help(v) : ""}`);
    return err.exit;
  }
}

// ——— the MCP tools made from the commands ———

/** An MCP tool for each command marked `mcp`, its input schema from the command's arguments and options. */
export function cliTools() {
  return COMMANDS.filter((c) => c.mcp).map((c) => {
    const properties = {};
    const required = [];
    for (const a of c.args) {
      properties[a.name] = { type: "string", description: a.description };
      if (a.required) required.push(a.name);
    }
    for (const o of c.options) {
      if (o.name === "json") continue;
      properties[o.name] = o.value
        ? { type: "string", description: `${o.description} (${o.value})`, ...(o.name === "detail" ? { enum: DETAILS } : {}) }
        : { type: "boolean", description: o.description };
    }
    return {
      name: c.mcp,
      description: `${c.summary} (\`tallao ${c.name}\`; the answer is its --json envelope.)`,
      inputSchema: { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false },
    };
  });
}

/** Runs the command behind an MCP tool made by `cliTools`; null when `name` is not one of them. */
export function callCliTool(name, args, io) {
  const c = COMMANDS.find((x) => x.mcp === name);
  if (!c) return null;
  args = args && typeof args === "object" ? args : {};
  const argv = [c.name];
  for (const a of c.args) if (args[a.name] !== undefined && args[a.name] !== "") argv.push(String(args[a.name]));
  for (const o of c.options) {
    if (o.name === "json" || args[o.name] === undefined || args[o.name] === false) continue;
    argv.push(`--${o.name}`);
    if (o.value) argv.push(String(args[o.name]));
  }
  argv.push("--json");
  let out = "";
  run(argv, { ...io, out: (s) => (out += s), err: (s) => (out += s) });
  let isError = false;
  try {
    isError = JSON.parse(out).ok === false;
  } catch {
    isError = true;
  }
  return isError ? { content: [{ type: "text", text: out }], isError: true } : { content: [{ type: "text", text: out }] };
}
