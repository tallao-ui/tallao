// The `tallao` command (bin/tallao.mjs runs `run`). Every command but `mcp` takes `--json`:
// one JSON object on stdout, `{ ok: true, command, data }` or `{ ok: false, command, error: { code, message } }`,
// so an agent can read the answer without parsing prose. Exit code 0 on success, 1 on an error,
// 2 on a usage error. No dependencies.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_INPUT, callTool, closest, demoCode, find, findStarter, loadData, loadStarters, searchScored } from "./mcp-core.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_URL = "https://tallao-ui.github.io/tallao/docs/#/c/";
const SOURCE_URL = "https://github.com/tallao-ui/tallao/blob/main/";
export const BLOCK_START = "<!-- tallao:start -->";
export const BLOCK_END = "<!-- tallao:end -->";
export const AGENTS = ["agents", "claude", "cursor", "gemini"];
const SKILL = path.join(".claude", "skills", "build-with-tallao", "SKILL.md");
const MCP_ENTRY = { command: "npx", args: ["-y", "tallao", "mcp"] };

const version = (root) => JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;

export const help = (v) => `tallao ${v}: Svelte 5 UI kit for generative interfaces

Usage:
  tallao init [--agent <list>] [--mcp] [--dry-run] [--force]
                        write tallao's rules for coding agents into this project: a block in
                        AGENTS.md, and per agent CLAUDE.md + the build-with-tallao skill (claude),
                        .cursor/rules/tallao.mdc (cursor), GEMINI.md (gemini). <list> is
                        agents,claude,cursor,gemini or all; by default the ones this project
                        already uses. --mcp also adds the tallao MCP server to their settings.
  tallao starter --list                 the starters: whole screens built only from the kit
  tallao starter <name> <path> [--force]
                        write a starter (agent, admin, dashboard) into the app
  tallao component <Name>               a component's contract: import, usage, props, accessibility
  tallao component --list [--family <id>]
  tallao search <words>                 the components that fit a need
  tallao mcp                            start the docs MCP server on stdio
  tallao --version | --help

  --json                every command but mcp: one JSON object on stdout

MCP client settings:
  { "mcpServers": { "tallao": { "command": "npx", "args": ["-y", "tallao", "mcp"] } } }
`;

class CliError extends Error {
  constructor(code, message, exit = 1) {
    super(message);
    this.code = code;
    this.exit = exit;
  }
}

/** Splits argv into positionals and flags; `--name value` for the flags in `withValue`. */
export function parseArgs(argv, withValue = ["agent", "family", "dir"]) {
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
      } else flags[k] = true;
    } else if (a === "-h") flags.help = true;
    else if (a === "-v") flags.version = true;
    else pos.push(a);
  }
  return { pos, flags };
}

const tooLong = (field, s) => {
  if (String(s).length > MAX_INPUT) throw new CliError("E_TOO_LONG", `"${field}" is too long (${String(s).length} characters, at most ${MAX_INPUT}).`, 2);
};

// ——— components ———

/** A component's contract as data: what `get_component` prints, without the prose. */
export function componentData(name, data, root = ROOT) {
  const q = String(name ?? "").trim().toLowerCase();
  tooLong("name", q);
  const hit = q && find(q, data);
  if (!hit) throw new CliError("E_UNKNOWN_COMPONENT", `Unknown component "${name}". Closest: ${closest(q, data).join(", ")}.`);
  const { c, part } = hit;
  const names = [c.name, ...(c.parts ?? []).map((p) => p.name)];
  return {
    name: c.name,
    slug: c.slug,
    part: part ? part.name : null,
    purpose: c.purpose,
    import: `import { ${names.join(", ")} } from "${c.entry}";`,
    entry: c.entry,
    docs: `${DOCS_URL}${c.slug}`,
    source: `${SOURCE_URL}${c.file}`,
    usage: demoCode(c.slug, root) ?? c.example,
    props: c.props ?? [],
    parts: (c.parts ?? []).map((p) => ({ name: p.name, purpose: p.purpose, props: p.props ?? [] })),
    details: String(c.details ?? "").split(/\r?\n/).map((l) => l.trim()).join("\n").trim(),
  };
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
    components: f.items.map((s) => data.components[s]).filter(Boolean).map((c) => ({ name: c.name, slug: c.slug, purpose: c.purpose })),
  }));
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

// ——— init ———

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
    "This app builds its screens with tallao (Svelte 5). Written by `npx tallao init`: run it again to",
    "refresh this block, and write your own notes outside it.",
    "",
    '- Import "tallao/tokens.css" and "tallao/base.css" once, in the root layout. Components and `toast` come',
    '  from "tallao", transitions from "tallao/motion".',
    "- Before you use a component, read its contract: `npx tallao component <Name>` (or the tallao MCP tool",
    "  `get_component`). Use only the props it lists: never invent props, variants or snippets.",
    '- Do not hand-roll what the kit has: `npx tallao search "<need>"` first.',
    `- For a whole screen, start from a starter (${starters.map((s) => s.name).join(", ")}): \`npx tallao starter <name> <path>\`.`,
    "  Keep its order of pieces and who owns which state; change the data.",
    "- Style with the `--ta-*` tokens, never raw colours, sizes or durations. The kit honours reduced motion: do",
    "  not add your own `matchMedia` check or raw `svelte/transition` functions.",
    "- The kit's own texts are English; `setLabels(es)` in the root component switches them to Spanish.",
    "- Everything in one read: node_modules/tallao/llms.txt.",
    "",
    "Components by family:",
    ...families,
    BLOCK_END,
  ].join("\n");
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
  let json = {};
  if (text.trim()) {
    try {
      json = JSON.parse(text);
    } catch {
      throw new CliError("E_BAD_JSON", `${file} is not valid JSON: fix it, or add the server by hand: "tallao": ${JSON.stringify(MCP_ENTRY)}`);
    }
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) throw new CliError("E_BAD_JSON", `${file} is not a JSON object.`);
  json.mcpServers = { ...(json.mcpServers ?? {}), tallao: MCP_ENTRY };
  return JSON.stringify(json, null, 2) + "\n";
}

/** The agents this project already uses: AGENTS.md always, the others when their files exist. */
export function detectAgents(dir) {
  const has = (p) => fs.existsSync(path.join(dir, p));
  return AGENTS.filter((a) => a === "agents" || (a === "claude" && (has("CLAUDE.md") || has(".claude"))) || (a === "cursor" && has(".cursor")) || (a === "gemini" && (has("GEMINI.md") || has(".gemini"))));
}

/**
 * The files `init` writes, as [{ file, action, text }] with paths relative to `dir`. Pure apart
 * from reading the current files; `action` is "create", "update" or "unchanged".
 */
export function planInit(dir, { agents, mcp = false, data, root = ROOT }) {
  const block = agentBlock(data, root);
  const plan = [];
  const read = (rel) => (fs.existsSync(path.join(dir, rel)) ? fs.readFileSync(path.join(dir, rel), "utf8") : null);
  const put = (rel, next) => {
    const cur = read(rel);
    const same = cur !== null && cur.replace(/\r\n/g, "\n") === next;
    plan.push({ file: rel.split(path.sep).join("/"), action: cur === null ? "create" : same ? "unchanged" : "update", text: next });
  };
  // A file that imports AGENTS.md (`@AGENTS.md`) already gets the block through it.
  const importsAgents = (t) => /^@(\.\/)?AGENTS\.md\s*$/m.test(t ?? "");

  put("AGENTS.md", upsertBlock(read("AGENTS.md") ?? "", block));
  if (agents.includes("claude")) {
    const cur = read("CLAUDE.md");
    if (cur === null) put("CLAUDE.md", "@AGENTS.md\n");
    else if (!importsAgents(cur)) put("CLAUDE.md", upsertBlock(cur, block));
    put(SKILL, fs.readFileSync(path.join(root, SKILL), "utf8").replace(/\r\n/g, "\n"));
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

// ——— run ———

/**
 * Runs one command. `io` carries `cwd`, `out` and `err` (functions that take a string) and
 * optionally `root` (the package) and `data` (components.json). Returns the exit code; `mcp`
 * is handled by bin/tallao.mjs, which never returns from it.
 */
export function run(argv, io) {
  const root = io.root ?? ROOT;
  const v = version(root);
  let json = argv.includes("--json");
  const [cmd, ...rest] = argv;
  const ok = (data, textOut) => {
    if (json) io.out(JSON.stringify({ ok: true, command: cmd, data }, null, 2) + "\n");
    else io.out(textOut.endsWith("\n") ? textOut : textOut + "\n");
    return 0;
  };
  try {
    const { pos, flags } = parseArgs(rest);
    json = Boolean(flags.json);
    const data = () => io.data ?? (io.data = loadData(root));
    const text = (r) => {
      if (r.isError) throw new CliError(/component/i.test(r.content[0].text) ? "E_UNKNOWN_COMPONENT" : "E_TOOL", r.content[0].text);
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
        return ok({ version: v }, v);
      case "search": {
        const q = pos.join(" ").trim();
        if (!q) throw new CliError("E_USAGE", 'Give what you need: tallao search "date range"', 2);
        tooLong("query", q);
        const hits = searchScored(q.toLowerCase(), data()).map(({ c }) => ({ name: c.name, slug: c.slug, purpose: c.purpose }));
        return ok(hits, text(callTool("search_components", { query: q }, data(), root)));
      }
      case "component": {
        if (flags.list) {
          const fams = listData(flags.family, data());
          return ok(fams, text(callTool("list_components", flags.family ? { family: flags.family } : {}, data(), root)));
        }
        if (!pos[0]) throw new CliError("E_USAGE", "Give a component name: tallao component Button (or --list)", 2);
        const c = componentData(pos[0], data(), root);
        return ok(c, text(callTool("get_component", { name: pos[0] }, data(), root)));
      }
      case "starter": {
        if (flags.list || !pos.length) {
          const list = loadStarters(root);
          return ok(list, text(callTool("list_starters", {}, data(), root)));
        }
        if (!pos[1]) throw new CliError("E_USAGE", `Give where to write it: tallao starter ${pos[0]} src/routes/+page.svelte`, 2);
        const r = writeStarter(pos[0], pos[1], { cwd: io.cwd, force: Boolean(flags.force), root });
        return ok(r, `Wrote ${r.file} (starter "${r.name}": ${r.components.length} components). Your root layout must import "tallao/tokens.css" and "tallao/base.css".`);
      }
      case "init": {
        const dir = path.resolve(io.cwd, typeof flags.dir === "string" ? flags.dir : ".");
        if (!fs.existsSync(path.join(dir, "package.json")) && !flags.force) {
          throw new CliError("E_NO_PROJECT", `No package.json in ${dir}: run init at the root of the app (or pass --force).`);
        }
        const agents = parseAgents(flags.agent, dir);
        const plan = planInit(dir, { agents, mcp: Boolean(flags.mcp), data: data(), root });
        if (!flags["dry-run"]) {
          for (const p of plan) {
            if (p.action === "unchanged") continue;
            const file = path.join(dir, p.file);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, p.text);
          }
        }
        const files = plan.map(({ file, action }) => ({ file, action }));
        const lines = files.map((f) => `${flags["dry-run"] ? "would " : ""}${f.action.padEnd(9)} ${f.file}`);
        if (!flags.mcp) lines.push("", "Add --mcp to also register the tallao MCP server for these agents (Codex: add it to ~/.codex/config.toml yourself).");
        return ok({ agents, dryRun: Boolean(flags["dry-run"]), files }, `tallao init (${agents.join(", ")})\n\n${lines.join("\n")}`);
      }
      default:
        throw new CliError("E_USAGE", `Unknown command "${cmd}". Run tallao --help.`, 2);
    }
  } catch (e) {
    const err = e instanceof CliError ? e : new CliError("E_INTERNAL", e instanceof Error ? e.message : String(e));
    if (json) io.out(JSON.stringify({ ok: false, command: cmd ?? null, error: { code: err.code, message: err.message } }, null, 2) + "\n");
    else io.err(`tallao: ${err.message}\n${err.exit === 2 ? "\n" + help(v) : ""}`);
    return err.exit;
  }
}
