/**
 * The `tallao` command (scripts/cli.mjs): init, starter, component, search and `--json`, run
 * in-process against temporary directories, plus one real `node bin/tallao.mjs` call.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// @ts-expect-error a plain Node script, with no type declarations
import { BLOCK_END, BLOCK_START, run, upsertBlock, upsertMcp } from "../../scripts/cli.mjs";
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

function cli(argv: string[], cwd = process.cwd()) {
  let out = "";
  let err = "";
  const code = run(argv, { cwd, data, out: (s: string) => (out += s), err: (s: string) => (err += s) }) as number;
  return { code, out, err, json: argv.includes("--json") ? JSON.parse(out) : null };
}

const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), "utf8");

describe("tallao cli: lookups", () => {
  it("prints help and the version", () => {
    expect(cli([]).out).toContain("tallao init");
    expect(cli(["--version"]).out.trim()).toBe(version);
    expect(cli(["--version", "--json"]).json).toEqual({ ok: true, command: "--version", data: { version } });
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
    expect(bad.json).toMatchObject({ ok: false, error: { code: "E_UNKNOWN_COMPONENT" } });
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
});

describe("tallao bin", () => {
  it("runs as a command with --json and an exit code", () => {
    const ok = spawnSync(process.execPath, ["bin/tallao.mjs", "search", "button", "--json"], { encoding: "utf8" });
    expect(ok.status).toBe(0);
    expect(JSON.parse(ok.stdout).data[0].name).toBe("Button");
    const bad = spawnSync(process.execPath, ["bin/tallao.mjs", "component", "Nope", "--json"], { encoding: "utf8" });
    expect(bad.status).toBe(1);
    expect(JSON.parse(bad.stdout).error.code).toBe("E_UNKNOWN_COMPONENT");
  });
});
