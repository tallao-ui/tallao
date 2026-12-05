/**
 * tallao — starters
 *
 * Writes `starters/<name>.svelte` and `starters/index.json` from the demo compositions in `src/`,
 * with their imports rewritten from `$lib/…` to the package (`tallao`, `tallao/motion`…), so an
 * app can copy a whole screen built only from the kit: `npx tallao starter agent src/routes/+page.svelte`.
 *
 *   node scripts/starters.mjs           writes starters/
 *   node scripts/starters.mjs --check   exits 1 if starters/ is not what the demos give
 *
 * The demos stay the source: change `src/AgentDemo.svelte`, run this, commit both.
 * `tests/ssr/starters.test.ts` runs the check and renders every starter on the server.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "starters");

export const STARTERS = [
  {
    name: "agent",
    title: "Agent run screen",
    description:
      "A whole agent run: the request, the context given, reasoning, tool calls, tasks in flight, a human approval, the streamed answer with sources, a next step and usage. The run is simulated with timers: replace them with your agent's events.",
    source: "src/AgentDemo.svelte",
    keywords: ["agent", "ai", "assistant", "chat", "copilot", "llm", "run", "tool", "approval", "prompt", "stream", "reasoning", "bot"],
  },
  {
    name: "admin",
    title: "Admin list and detail pages",
    description:
      "A model list page (PageHeader, FilterBar with saved views, SelectionBar, DataTable, Pagination) and a record detail page (Tabs, fields, DescriptionList, Timeline, DiffView, SaveBar) inside an AppShell. Needs a <Toaster /> in the layout for its toasts.",
    source: "src/AdminDemo.svelte",
    keywords: ["admin", "crud", "list", "table", "record", "detail", "edit", "form", "users", "posts", "settings", "backoffice", "cms", "filter", "panel", "manage"],
  },
  {
    name: "dashboard",
    title: "Public dashboard",
    description:
      "A report on a DashboardGrid: four KpiCards, then a ChartCard per chart (scatter, line with a measure toggle, bar list, donut, stacked bars, heatmap, funnel) and the figures (comparison bar, gauge, big number, icon array, timeline).",
    source: "src/DashboardDemo.svelte",
    keywords: ["dashboard", "report", "analytics", "kpi", "chart", "metrics", "stats", "bi", "infographic", "graph", "overview", "insights"],
  },
];

const IMPORTS = [
  ["$lib/components", "tallao"],
  ["$lib/toast.svelte", "tallao"],
  ["$lib/motion", "tallao/motion"],
  ["$lib/code", "tallao/code"],
  ["$lib/map", "tallao/map"],
  ["$lib/sound", "tallao/sound"],
];

/** The starter's source: the demo with package imports and a first comment saying where it came from. */
export function toStarter(source, starter) {
  let s = source.replace(/\r\n/g, "\n");
  for (const [from, to] of IMPORTS) s = s.split(`from "${from}"`).join(`from "${to}"`);
  const left = s.match(/from "(\$lib[^"]*|\.{1,2}\/[^"]*)"/);
  if (left) throw new Error(`${starter.source}: import "${left[1]}" has no package entry point; a starter may only import from tallao`);
  const note =
    `<!-- tallao starter "${starter.name}" (from ${starter.source}). Copy it, keep the order of the pieces and who owns which state, change the data.\n` +
    `     Your root layout imports "tallao/tokens.css" and "tallao/base.css" once. Refresh it with: npx tallao starter ${starter.name} <path> --force -->\n`;
  return note + s;
}

/** Names imported from the `tallao` entry points, without the types. */
export function componentsOf(starterSource) {
  const names = new Set();
  for (const m of starterSource.matchAll(/import \{([^}]*)\} from "tallao(?:\/\w+)?"/g)) {
    for (const part of m[1].split(",")) {
      const n = part.trim();
      if (n && !n.startsWith("type ") && /^[A-Z]/.test(n)) names.add(n);
    }
  }
  return [...names].sort();
}

/** Every starter file, keyed by its path relative to the repository root. */
export function generate(root = ROOT) {
  const files = {};
  const index = [];
  for (const st of STARTERS) {
    const code = toStarter(fs.readFileSync(path.join(root, st.source), "utf8"), st);
    const file = `starters/${st.name}.svelte`;
    files[file] = code;
    index.push({ name: st.name, title: st.title, description: st.description, keywords: st.keywords, file, components: componentsOf(code) });
  }
  files["starters/index.json"] = JSON.stringify(index, null, 2) + "\n";
  return files;
}

/** Whether starters/ matches the demos (line endings aside). */
export function isCurrent(root = ROOT) {
  for (const [rel, text] of Object.entries(generate(root))) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") !== text) return false;
  }
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    if (!isCurrent()) {
      console.error("starters/ is out of date: run `pnpm starters` and include the result.");
      process.exit(1);
    }
    console.log("starters/ is up to date.");
  } else {
    fs.mkdirSync(OUT, { recursive: true });
    for (const [rel, text] of Object.entries(generate())) fs.writeFileSync(path.join(ROOT, rel), text);
    console.log(`starters/: ${STARTERS.length} starters.`);
  }
}
