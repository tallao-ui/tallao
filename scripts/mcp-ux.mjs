// The `ux_check` MCP tool: runs `tallao ux` (ux/inspect.mjs) on pages of this machine and returns
// its report, so an agent can measure what it built before calling it done. It is the only async
// tool: it opens a real browser, which takes from a few seconds to a few minutes.
//
// Limits, because the caller is a model and its input may come from a page it read:
// - URLs only on this machine (localhost, 127.0.0.1, [::1]), or site paths with `serve`;
// - `serve` and `dir` must stay inside the folder the server was started in;
// - at most 10 URLs, 5 minutes, and never --accept (the baseline is the person's call).
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const MAX_URLS = 10;
const TIMEOUT_MS = 5 * 60_000;
const MAX_REPORT = 24_000;

export const uxTool = {
  name: "ux_check",
  description:
    "Measure pages on this machine in a real browser with `tallao ux`: axe with contrast, values that are not --ta-* tokens, 44px touch targets, sideways overflow at 320px, a visible focus ring on every Tab stop, reduced motion, text 40% longer, and screenshots against the last accepted ones. Returns the Markdown report; errors above ux/baseline.json are marked worse. Use it before saying a page is done.",
  inputSchema: {
    type: "object",
    properties: {
      urls: {
        type: "array",
        items: { type: "string" },
        maxItems: MAX_URLS,
        description: "Pages to measure: http(s)://localhost:<port>/… (or 127.0.0.1), or site paths such as /settings when `serve` is set.",
      },
      serve: { type: "string", description: "Optional built folder (e.g. build, dist) to serve on 127.0.0.1; then urls are paths inside it." },
      scope: { type: "string", description: "Optional CSS selector to measure only that part of each page (e.g. main)." },
      dir: { type: "string", description: "Folder for the report, shots and baseline.json, relative to the project (default ux)." },
    },
    required: ["urls"],
    additionalProperties: false,
  },
};

const text = (t, isError) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i;

/** A path given by the caller, resolved inside `cwd`; null when it would leave it. */
function inside(cwd, p) {
  const abs = path.resolve(cwd, p);
  return abs === cwd || abs.startsWith(cwd + path.sep) ? abs : null;
}

/** Checks the arguments; returns the inspector's argv or an error message. */
export function uxArgv(args, cwd) {
  args = args && typeof args === "object" ? args : {};
  const urls = Array.isArray(args.urls) ? args.urls.filter((u) => typeof u === "string" && u.trim()) : [];
  if (!urls.length) return { error: "urls is required: one or more pages on this machine." };
  if (urls.length > MAX_URLS) return { error: `At most ${MAX_URLS} urls per call.` };
  const argv = [];
  if (args.serve !== undefined) {
    const folder = typeof args.serve === "string" ? inside(cwd, args.serve) : null;
    if (!folder) return { error: "serve must be a folder inside the project." };
    if (!existsSync(folder)) return { error: `serve: ${args.serve} does not exist (build it first).` };
    argv.push("--serve", folder);
  }
  for (const u of urls) {
    const ok = args.serve !== undefined ? u.startsWith("/") && !u.startsWith("//") : LOCAL.test(u);
    if (!ok) return { error: args.serve !== undefined ? `With serve, urls are site paths such as /settings: ${u}` : `Only pages on this machine (localhost, 127.0.0.1, [::1]): ${u}` };
    argv.push("--url", u);
  }
  if (args.scope !== undefined) {
    if (typeof args.scope !== "string" || !args.scope.trim() || args.scope.length > 200) return { error: "scope must be a CSS selector." };
    argv.push("--scope", args.scope);
  }
  const dir = inside(cwd, typeof args.dir === "string" && args.dir.trim() ? args.dir : "ux");
  if (!dir) return { error: "dir must be a folder inside the project." };
  argv.push("--dir", dir);
  return { argv, dir };
}

/** Runs the inspector and returns an MCP tool result. */
export async function runUxCheck(args, { cwd, root }) {
  cwd = path.resolve(cwd);
  const checked = uxArgv(args, cwd);
  if (checked.error) return text(checked.error, true);
  const need = createRequire(path.join(cwd, "package.json"));
  const missing = ["playwright-core", "axe-core"].filter((d) => {
    try {
      need.resolve(d);
      return false;
    } catch {
      try {
        createRequire(path.join(root, "package.json")).resolve(d);
        return false;
      } catch {
        return true;
      }
    }
  });
  if (missing.length) return text(`tallao ux needs ${missing.join(" and ")}: pnpm add -D ${missing.join(" ")}`, true);

  const reportFile = path.join(checked.dir, "out", "report.md");
  // a crash also exits 1: without this, an old report would pass for this run's
  rmSync(reportFile, { force: true });
  const { code, output, timedOut } = await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(root, "ux", "inspect.mjs"), ...checked.argv], { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const keep = (d) => (output = (output + d).slice(-4000));
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
    child.on("close", (c) => {
      clearTimeout(timer);
      resolve({ code: c, output, timedOut: c === null });
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: -1, output: String(e.message) });
    });
  });
  if (timedOut) return text(`tallao ux did not finish in ${TIMEOUT_MS / 60_000} minutes.\n${output.trim()}`, true);
  // 0: no page got worse; 1: a page has more errors than the baseline accepts. Both have a report.
  if ((code !== 0 && code !== 1) || !existsSync(reportFile)) return text(`tallao ux failed (exit ${code}).\n${output.trim()}`, true);
  let report = readFileSync(reportFile, "utf8");
  if (report.length > MAX_REPORT) report = `${report.slice(0, MAX_REPORT)}\n\n… cut; the whole report is ${path.relative(cwd, reportFile)}`;
  const verdict =
    code === 1
      ? "WORSE than the baseline: fix the new errors (the person decides whether to accept them with `tallao ux --accept`)."
      : "Not worse than the baseline.";
  return text(`${verdict}\nReport: ${path.relative(cwd, reportFile)}\n\n${report}`);
}
