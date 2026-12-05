/**
 * The `tallao` command (scripts/cli.mjs): init, starter, component, search and `--json`, run
 * in-process against temporary directories, plus one real `node bin/tallao.mjs` call.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// @ts-expect-error a plain Node script, with no type declarations
import { BLOCK_END, BLOCK_START, COMMANDS, ERROR_CODES, callCliTool, cliTools, run, upsertBlock, upsertMcp } from "../../scripts/cli.mjs";
// @ts-expect-error a plain Node script, with no type declarations
import { loadData } from "../../scripts/mcp-core.mjs";

const data = loadData();
const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version as string;

function tmp(files: Record<string, string> = { "package.json": "{}" }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tallao-cli-"));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}

function cli(argv: string[], cwd = process.cwd(), home = os.tmpdir()) {
  let out = "";
  let err = "";
  const code = run(argv, { cwd, data, home, out: (s: string) => (out += s), err: (s: string) => (err += s) }) as number;
  return { code, out, err, json: argv.includes("--json") ? JSON.parse(out) : null };
}

const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), "utf8");

describe("tallao cli: lookups", () => {
  it("prints help and the version", () => {
    expect(cli([]).out).toContain("tallao init");
    expect(cli(["--version"]).out.trim()).toBe(version);
    expect(cli(["--version", "--json"]).json).toEqual({ apiVersion: 1, type: "version", ok: true, data: { version }, meta: { tallao: version, command: "--version" } });
  });

  it("component prints the contract, and --json gives it as data", () => {
    expect(cli(["component", "Button"]).out).toContain('import { Button } from "tallao"');
    const { json } = cli(["component", "button", "--json"]);
    expect(json.ok).toBe(true);
    expect(json.data.name).toBe("Button");
    expect(json.data.import).toBe('import { Button } from "tallao";');
    expect(json.data.props.some((p: { name: string }) => p.name === "variant")).toBe(true);
    expect(json.data.usage).toContain("<Button");
  });

  it("component errors carry a stable code and an exit code", () => {
    const bad = cli(["component", "Buton2", "--json"]);
    expect(bad.code).toBe(1);
    expect(bad.json).toMatchObject({ apiVersion: 1, type: "error", ok: false, error: { code: "E_UNKNOWN_COMPONENT" }, meta: { command: "component" } });
    expect(bad.json.error.message).toContain("Button");
    expect(cli(["component", "--json"]).json.error.code).toBe("E_USAGE");
    expect(cli(["component", "--json"]).code).toBe(2);
    expect(cli(["component", "x".repeat(500), "--json"]).json.error.code).toBe("E_TOO_LONG");
    expect(cli(["component", "--list", "--family", "nope", "--json"]).json.error.code).toBe("E_UNKNOWN_FAMILY");
    const text = cli(["nope"]);
    expect(text.code).toBe(2);
    expect(text.err).toContain('Unknown command "nope"');
  });

  it("component --list groups by family", () => {
    const { json } = cli(["component", "--list", "--family", "forms", "--json"]);
    expect(json.data).toHaveLength(1);
    expect(json.data[0].components.map((c: { name: string }) => c.name)).toContain("Input");
  });

  it("search finds a component from words", () => {
    expect(cli(["search", "date", "range"]).out.split("\n")[0]).toMatch(/^DateRangePicker /);
    const { json } = cli(["search", "tree", "--json"]);
    expect(json.data[0].name).toBe("TreeView");
    expect(cli(["search", "--json"]).json.error.code).toBe("E_USAGE");
  });
});

describe("tallao cli: starters", () => {
  it("lists them", () => {
    const { json } = cli(["starter", "--list", "--json"]);
    expect(json.data.map((s: { name: string }) => s.name)).toEqual(["agent", "admin", "dashboard"]);
    expect(cli(["starter"]).out).toContain("agent — Agent run screen");
  });

  it("writes one into a file or a directory, and never overwrites without --force", () => {
    const dir = tmp();
    const r = cli(["starter", "agent", "src/routes/+page.svelte", "--json"], dir);
    expect(r.json.data.file).toBe("src/routes/+page.svelte");
    expect(read(dir, "src/routes/+page.svelte")).toBe(read(process.cwd(), "starters/agent.svelte"));

    fs.mkdirSync(path.join(dir, "src/lib"), { recursive: true });
    expect(cli(["starter", "dashboard", "src/lib", "--json"], dir).json.data.file).toBe("src/lib/Dashboard.svelte");

    const again = cli(["starter", "agent", "src/routes/+page.svelte", "--json"], dir);
    expect(again.json.error.code).toBe("E_EXISTS");
    expect(cli(["starter", "agent", "src/routes/+page.svelte", "--force", "--json"], dir).json.ok).toBe(true);

    expect(cli(["starter", "nope", "x.svelte", "--json"], dir).json.error.code).toBe("E_UNKNOWN_STARTER");
    expect(cli(["starter", "agent", "page.tsx", "--json"], dir).json.error.code).toBe("E_USAGE");
    expect(cli(["starter", "agent", "--json"], dir).json.error.code).toBe("E_USAGE");
  });
});

describe("tallao cli: init", () => {
  it("writes the block into AGENTS.md and refreshes only the block", () => {
    const dir = tmp({ "package.json": "{}", "AGENTS.md": "# My app\n\nOur own rules.\n" });
    const first = cli(["init", "--json"], dir);
    expect(first.json.data.agents).toEqual(["agents"]);
    expect(first.json.data.files).toEqual([{ file: "AGENTS.md", action: "update" }]);
    const text = read(dir, "AGENTS.md");
    expect(text.startsWith("# My app\n\nOur own rules.\n\n" + BLOCK_START)).toBe(true);
    expect(text).toContain(`## UI kit: tallao ${version}`);
    expect(text).toContain("npx tallao component <Name>");
    expect(text).toMatch(/^- Forms: .*\bInput\b/m);

    expect(cli(["init", "--json"], dir).json.data.files).toEqual([{ file: "AGENTS.md", action: "unchanged" }]);
    fs.writeFileSync(path.join(dir, "AGENTS.md"), read(dir, "AGENTS.md").replace("## UI kit", "## Old kit") + "\nMore of ours.\n");
    cli(["init"], dir);
    const after = read(dir, "AGENTS.md");
    expect(after).toContain("## UI kit");
    expect(after).not.toContain("Old kit");
    expect(after.endsWith("More of ours.\n")).toBe(true);
    expect(after.split(BLOCK_START)).toHaveLength(2);
  });

  it("detects the agents in use and writes their files", () => {
    const dir = tmp({ "package.json": "{}", "CLAUDE.md": "# Claude notes\n", ".cursor/rules/other.mdc": "x" });
    const { json } = cli(["init", "--json"], dir);
    expect(json.data.agents).toEqual(["agents", "claude", "cursor"]);
    expect(json.data.files.map((f: { file: string }) => f.file)).toEqual([
      "AGENTS.md",
      "CLAUDE.md",
      ".claude/skills/build-with-tallao/SKILL.md",
      ".cursor/rules/tallao.mdc",
    ]);
    expect(read(dir, "CLAUDE.md")).toContain(BLOCK_START);
    expect(read(dir, ".claude/skills/build-with-tallao/SKILL.md")).toContain("name: build-with-tallao");
    const mdc = read(dir, ".cursor/rules/tallao.mdc");
    expect(mdc.startsWith("---\ndescription:")).toBe(true);
    expect(mdc).not.toContain(BLOCK_START);
  });

  it("leaves a CLAUDE.md that imports AGENTS.md alone, and creates one that does", () => {
    const imports = tmp({ "package.json": "{}", "CLAUDE.md": "@AGENTS.md\n\nMore.\n" });
    cli(["init", "--agent", "claude"], imports);
    expect(read(imports, "CLAUDE.md")).toBe("@AGENTS.md\n\nMore.\n");
    const fresh = tmp();
    cli(["init", "--agent", "claude"], fresh);
    expect(read(fresh, "CLAUDE.md")).toBe("@AGENTS.md\n");
  });

  it("--mcp merges the server into the settings, keeping the others", () => {
    const dir = tmp({ "package.json": "{}", ".mcp.json": JSON.stringify({ mcpServers: { other: { command: "x" } } }) });
    cli(["init", "--agent", "all", "--mcp"], dir);
    const mcp = JSON.parse(read(dir, ".mcp.json"));
    expect(Object.keys(mcp.mcpServers)).toEqual(["other", "tallao"]);
    expect(mcp.mcpServers.tallao).toEqual({ command: "npx", args: ["-y", "tallao", "mcp"] });
    expect(JSON.parse(read(dir, ".cursor/mcp.json")).mcpServers.tallao.command).toBe("npx");
    expect(JSON.parse(read(dir, ".gemini/settings.json")).mcpServers.tallao.command).toBe("npx");
    expect(read(dir, "GEMINI.md")).toContain(BLOCK_START);
  });

  it("--dry-run writes nothing; bad settings and a missing project are refused", () => {
    const dir = tmp();
    const { json } = cli(["init", "--agent", "codex", "--dry-run", "--json"], dir);
    expect(json.data).toMatchObject({ agents: ["agents"], dryRun: true, files: [{ file: "AGENTS.md", action: "create" }] });
    expect(fs.existsSync(path.join(dir, "AGENTS.md"))).toBe(false);

    const broken = tmp({ "package.json": "{}", ".mcp.json": "{ nope" });
    const r = cli(["init", "--agent", "claude", "--mcp", "--json"], broken);
    expect(r.json.error.code).toBe("E_BAD_JSON");
    expect(read(broken, ".mcp.json")).toBe("{ nope");
    expect(fs.existsSync(path.join(broken, "AGENTS.md"))).toBe(false);

    expect(cli(["init", "--json"], tmp({})).json.error.code).toBe("E_NO_PROJECT");
    expect(cli(["init", "--agent", "vim", "--json"], dir).json.error.code).toBe("E_USAGE");
  });

  it("upsertBlock and upsertMcp", () => {
    expect(upsertBlock("", "B")).toBe("B\n");
    expect(upsertBlock("a\r\n", "B")).toBe("a\n\nB\n");
    expect(upsertBlock(`x\n${BLOCK_START}\nold\n${BLOCK_END}\ny\n`, "NEW")).toBe("x\nNEW\ny\n");
    expect(JSON.parse(upsertMcp("", ".mcp.json"))).toEqual({ mcpServers: { tallao: { command: "npx", args: ["-y", "tallao", "mcp"] } } });
  });

  it("--skill user writes the skill under the home directory; --skill none writes none", () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "tallao-home-"));
    const dir = tmp();
    const { json } = cli(["init", "--agent", "claude", "--skill", "user", "--json"], dir, home);
    expect(json.data.files.map((f: { file: string }) => f.file)).toContain("~/.claude/skills/build-with-tallao/SKILL.md");
    expect(fs.existsSync(path.join(home, ".claude/skills/build-with-tallao/SKILL.md"))).toBe(true);
    expect(fs.existsSync(path.join(dir, ".claude/skills/build-with-tallao/SKILL.md"))).toBe(false);
    const none = tmp();
    cli(["init", "--agent", "claude", "--skill", "none"], none);
    expect(fs.existsSync(path.join(none, ".claude"))).toBe(false);
    expect(cli(["init", "--skill", "team", "--json"], none).json.error.code).toBe("E_USAGE");
  });

  it("the block carries the rules: starters, no loose divs or fixed styles, tokens, doctor", () => {
    const dir = tmp();
    cli(["init"], dir);
    const block = read(dir, "AGENTS.md");
    expect(block).toContain('npx tallao build "<idea>"');
    expect(block).toMatch(/No loose `<div>` layouts/);
    expect(block).toMatch(/no\s+`style=` attributes/);
    expect(block).toContain("npx tallao tokens");
    expect(block).toContain("npx tallao doctor");
  });
});

describe("tallao cli: build, search, tokens, detail", () => {
  it("build picks a starter and the components the idea names", () => {
    const { json } = cli(["build", "a support chat with tool approvals and usage", "--json"]);
    expect(json.type).toBe("build");
    expect(json.data.starter.name).toBe("agent");
    const names = json.data.components.map((c: { name: string }) => c.name);
    expect(names).toContain("ChatThread");
    expect(json.data.components.find((c: { name: string }) => c.name === "ChatMessage").inStarter).toBe(true);
    expect(json.data.next[0]).toBe("npx tallao starter agent <path>");
    // Words the starter already answers do not drag in look-alikes (edit → CodeEditor).
    const admin = cli(["build", "admin page to edit users", "--json"]).json.data;
    expect(admin.starter.name).toBe("admin");
    expect(admin.components.map((c: { name: string }) => c.name)).not.toContain("CodeEditor");
    expect(cli(["build", "a dashboard of sales kpis"]).out).toContain('"dashboard" starter');
    expect(cli(["build", "--json"]).json.error.code).toBe("E_USAGE");
  });

  it("search covers components, starters and tokens, with --kind and --limit", () => {
    const all = cli(["search", "accent", "--json"]).json.data as { kind: string; name: string }[];
    expect(all.some((r) => r.kind === "token" && r.name === "--ta-accent")).toBe(true);
    expect(all.some((r) => r.kind === "component")).toBe(true);
    const starters = cli(["search", "dashboard", "--kind", "starter", "--json"]).json.data;
    expect(starters).toEqual([expect.objectContaining({ kind: "starter", name: "dashboard" })]);
    expect(cli(["search", "a", "--limit", "2", "--json"]).json.data).toHaveLength(2);
    expect(cli(["search", "x", "--kind", "hook", "--json"]).json.error.code).toBe("E_USAGE");
    expect(cli(["search", "x", "--limit", "0", "--json"]).json.error.code).toBe("E_USAGE");
  });

  it("--detail trims the answer", () => {
    const brief = cli(["component", "Button", "--detail", "brief", "--json"]).json.data;
    expect(Object.keys(brief).sort()).toEqual(["import", "name", "part", "purpose"]);
    const compact = cli(["component", "Button", "--detail", "compact", "--json"]).json.data;
    expect(compact.props[0]).toEqual(expect.objectContaining({ name: "variant", optional: true }));
    expect(compact.usage).toBeUndefined();
    expect(cli(["component", "Button", "--json"]).json.data.usage).toContain("<Button");
    expect(cli(["search", "button", "--detail", "brief", "--json"]).json.data[0]).toEqual({ kind: "component", name: "Button" });
    expect(cli(["component", "--list", "--detail", "brief", "--json"]).json.data[0].components.every((c: unknown) => typeof c === "string")).toBe(true);
    expect(cli(["starter", "--list", "--detail", "brief", "--json"]).json.data[0]).toEqual({ name: "agent", title: "Agent run screen" });
    expect(cli(["component", "Button", "--detail", "huge", "--json"]).json.error.code).toBe("E_USAGE");
  });

  it("tokens lists the --ta-* tokens with dark and light values", () => {
    const tokens = cli(["tokens", "--json"]).json.data as { name: string; dark: string; light: string }[];
    expect(tokens.length).toBeGreaterThan(40);
    const surface = tokens.find((t) => t.name === "--ta-surface");
    expect(surface?.dark).toBeTruthy();
    expect(surface?.light).toBeTruthy();
    expect(surface?.dark).not.toBe(surface?.light);
    const durations = cli(["tokens", "duration", "--json"]).json.data as { name: string }[];
    expect(durations.map((t) => t.name)).toContain("--ta-duration-fast");
    expect(durations.every((t) => t.name.includes("duration"))).toBe(true);
  });

  it("manifest describes every command, error code and the envelope", () => {
    const m = cli(["manifest", "--json"]).json;
    expect(m.type).toBe("manifest");
    expect(m.data.commands.map((c: { name: string }) => c.name)).toEqual(COMMANDS.map((c: { name: string }) => c.name));
    expect(m.data.commands.map((c: { name: string }) => c.name)).toEqual(expect.arrayContaining(["init", "build", "search", "doctor", "swizzle", "theme", "upgrade", "manifest", "mcp"]));
    expect(Object.keys(m.data.errors)).toEqual(Object.keys(ERROR_CODES));
    expect(m.data.envelope.exitCodes[2]).toMatch(/usage/);
    // Every code the CLI can answer with is documented.
    const src = fs.readFileSync("scripts/cli.mjs", "utf8") + fs.readFileSync("scripts/project.mjs", "utf8");
    for (const code of new Set([...src.matchAll(/"(E_[A-Z_]+)"/g)].map((x) => x[1]))) expect(ERROR_CODES, code).toHaveProperty(code);
  });
});

describe("tallao cli: doctor, swizzle, theme, upgrade", () => {
  const app = (layout: string, deps = { tallao: "^0.8.0", svelte: "^5.29.0" }) =>
    tmp({ "package.json": JSON.stringify({ dependencies: deps }), "src/routes/+layout.svelte": layout });

  it("doctor passes a sound app and fails, with exit code 1, on invented names and an old Svelte", () => {
    const good = app('<script>\n  import "tallao/tokens.css";\n  import "tallao/base.css";\n  import { Button, toast, type DataSort } from "tallao";\n  import { rise } from "tallao/motion";\n</script>\n');
    cli(["init"], good);
    const ok = cli(["doctor", "--json"], good);
    expect(ok.code).toBe(0);
    expect(ok.json.data.ok).toBe(true);
    expect(ok.json.data.checks.every((c: { status: string }) => c.status === "pass")).toBe(true);

    const bad = app('<script>\n  import { Button, FancyThing } from "tallao";\n  import { nope } from "tallao/motion";\n</script>\n', { tallao: "^0.8.0", svelte: "^5.20.0" });
    const r = cli(["doctor", "--json"], bad);
    expect(r.code).toBe(1);
    const byId = Object.fromEntries(r.json.data.checks.map((c: { id: string; status: string; message: string }) => [c.id, c]));
    expect(byId.svelte.status).toBe("fail");
    expect(byId["tokens.css"].status).toBe("fail");
    expect(byId.imports.status).toBe("fail");
    expect(byId.imports.message).toContain("FancyThing");
    expect(byId.imports.message).toContain("nope (tallao/motion");
    expect(byId.imports.message).not.toContain("Button");
    expect(byId.agents.status).toBe("warn");
    expect(cli(["doctor"], bad).out).toContain("FAIL");

    const none = tmp({});
    expect(cli(["doctor", "--json"], none).json.data.checks[0]).toMatchObject({ id: "package", status: "fail" });
  });

  it("doctor warns about motion that skips the kit's rules, with file and line, and still passes", () => {
    const layout = [
      "<script>",
      '  import "tallao/tokens.css";',
      '  import "tallao/base.css";',
      '  import { fade } from "svelte/transition";',
      "</script>",
      "<div transition:fade></div>",
      "<style>",
      "  .a { transition: width 200ms ease; }",
      "  .b { transition: opacity var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease); }",
      "  .c { animation: spin 2s linear infinite; }",
      "  @keyframes grow { to { height: 10rem } }",
      "  @media (prefers-reduced-motion: reduce) { .b { transition-duration: 0.01ms; } }",
      "</style>",
      "",
    ].join("\n");
    const dir = app(layout);
    cli(["init"], dir);
    const r = cli(["doctor", "--json"], dir);
    expect(r.code).toBe(0);
    const byId = Object.fromEntries(r.json.data.checks.map((c: { id: string; status: string; message: string }) => [c.id, c]));
    const file = path.join("src", "routes", "+layout.svelte").replaceAll("\\", "/");
    expect(byId["motion-layout"].status).toBe("warn");
    expect(byId["motion-layout"].message.replaceAll("\\", "/")).toContain(`${file}:8`);
    expect(byId["motion-layout"].message.replaceAll("\\", "/")).toContain(`${file}:11`);
    expect(byId["motion-duration"].status).toBe("warn");
    // Only line 8: the tokens with fallbacks, the endless loop and the reduced-motion 0.01ms are fine.
    expect(byId["motion-duration"].message.replaceAll("\\", "/")).toMatch(new RegExp(`${file.replace(/[.+]/g, "\\$&")}:8\\.$`));
    expect(byId["motion-import"].status).toBe("warn");
    expect(byId["motion-import"].message.replaceAll("\\", "/")).toContain(`${file}:4`);
  });

  it("swizzle copies a component with the files it imports", () => {
    const dir = tmp();
    const { json } = cli(["swizzle", "Button", "--json"], dir);
    expect(json.data.file).toMatch(/^src\/lib\/tallao\/components\/button\.svelte$/);
    expect(json.data.files.length).toBeGreaterThan(1);
    for (const f of json.data.files) expect(fs.existsSync(path.join(dir, f)), f).toBe(true);
    expect(read(dir, json.data.file)).toMatch(/^<!-- Button, copied from tallao/);
    expect(cli(["swizzle", "Button", "--json"], dir).json.error.code).toBe("E_EXISTS");
    expect(cli(["swizzle", "Button", "--force", "--json"], dir).json.ok).toBe(true);
    expect(cli(["swizzle", "Nope", "--json"], dir).json.error.code).toBe("E_UNKNOWN_COMPONENT");
  });

  it("theme lists the themes and ejects tokens.css", () => {
    expect(cli(["theme", "list", "--json"]).json.data.map((t: { name: string }) => t.name)).toEqual(["dark", "light"]);
    const dir = tmp();
    const r = cli(["theme", "eject", "--json"], dir);
    expect(r.json.data.file).toBe("src/lib/tallao-tokens.css");
    expect(read(dir, "src/lib/tallao-tokens.css")).toContain("--ta-accent:");
    expect(cli(["theme", "eject", "--json"], dir).json.error.code).toBe("E_EXISTS");
    expect(cli(["theme", "eject", "x.txt", "--json"], dir).json.error.code).toBe("E_USAGE");
    expect(cli(["theme", "add", "--json"], dir).json.error.code).toBe("E_USAGE");
  });

  it("upgrade refreshes only the files init wrote and lists the versions since", () => {
    const dir = tmp({ "package.json": "{}", ".cursor/rules/x.mdc": "x" });
    cli(["init", "--agent", "agents,cursor"], dir);
    fs.writeFileSync(path.join(dir, "AGENTS.md"), read(dir, "AGENTS.md").replace(`tallao ${version}`, "tallao 0.7.0"));
    const { json } = cli(["upgrade", "--json"], dir);
    expect(json.data.from).toBe("0.7.0");
    expect(json.data.to).toBe(version);
    expect(json.data.files).toEqual([
      { file: "AGENTS.md", action: "update" },
      { file: ".cursor/rules/tallao.mdc", action: "unchanged" },
    ]);
    expect(json.data.changes[0].version).toBe(version);
    expect(read(dir, "AGENTS.md")).toContain(`tallao ${version}`);
    expect(fs.existsSync(path.join(dir, "CLAUDE.md"))).toBe(false);
    expect(cli(["upgrade", "--json"], tmp()).json.data.files).toEqual([]);
  });
});

describe("tallao cli: MCP tools from the commands", () => {
  it("each command marked mcp is a tool with a schema from its arguments", () => {
    const tools = cliTools() as { name: string; inputSchema: { properties: Record<string, { type: string }>; required?: string[] } }[];
    expect(tools.map((t) => t.name)).toEqual(["suggest_composition", "search", "list_tokens", "check_project", "cli_manifest"]);
    const search = tools.find((t) => t.name === "search")!;
    expect(search.inputSchema.required).toEqual(["query"]);
    expect(search.inputSchema.properties.limit.type).toBe("string");
    expect(search.inputSchema.properties.json).toBeUndefined();
  });

  it("a tool call runs the command and answers its JSON envelope", () => {
    const r = callCliTool("suggest_composition", { idea: "a dashboard with kpis" }, { cwd: process.cwd(), data }) as { content: { text: string }[]; isError?: boolean };
    const env = JSON.parse(r.content[0].text);
    expect(env.type).toBe("build");
    expect(env.data.starter.name).toBe("dashboard");
    const bad = callCliTool("search", {}, { cwd: process.cwd(), data }) as { isError?: boolean; content: { text: string }[] };
    expect(bad.isError).toBe(true);
    expect(JSON.parse(bad.content[0].text).error.code).toBe("E_USAGE");
    expect(callCliTool("get_component", {}, { cwd: process.cwd(), data })).toBeNull();
  });
});

describe("tallao bin", () => {
  it("runs as a command with --json and an exit code", () => {
    const ok = spawnSync(process.execPath, ["bin/tallao.mjs", "search", "button", "--json"], { encoding: "utf8" });
    expect(ok.status).toBe(0);
    expect(JSON.parse(ok.stdout).data[0].name).toBe("Button");
    const bad = spawnSync(process.execPath, ["bin/tallao.mjs", "component", "Nope", "--json"], { encoding: "utf8" });
    expect(bad.status).toBe(1);
    expect(JSON.parse(bad.stdout).error.code).toBe("E_UNKNOWN_COMPONENT");
  }, 30_000); // two cold Node processes; slow on a loaded Windows runner
});
