#!/usr/bin/env node
// MCP server for the tallao docs: JSON-RPC 2.0, no dependencies.
//   stdio (default): one JSON message per line; stdout carries only JSON-RPC, logs go to stderr.
//   --http [port] [--host <address>]: Streamable HTTP at POST http://<host>:<port>/mcp, answered as
//   application/json (no sessions, no server-sent events); 127.0.0.1:7341 by default.
// The docs tools live in scripts/mcp-core.mjs; the tools made from CLI commands in scripts/cli.mjs;
// `ux_check` (a browser run, the one async tool) in scripts/mcp-ux.mjs.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { callCliTool, cliTools } from "./cli.mjs";
import { callTool, loadData, tools as docsTools } from "./mcp-core.mjs";
import { runUxCheck, uxTool } from "./mcp-ux.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18"];
export const DEFAULT_PORT = 7341;
const log = (...a) => console.error("[tallao-docs]", ...a);

/** A JSON-RPC handler over the docs data: `handle(msg)` returns the reply, or null for a notification
    (a promise of the reply for `ux_check`). */
export function createHandler({ root = ROOT, cwd = process.cwd() } = {}) {
  const data = loadData(root);
  const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
  const tools = [...docsTools, ...cliTools(), uxTool];
  const reply = (id, result) => ({ jsonrpc: "2.0", id, result });
  const fail = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  return function handle(msg) {
    if (!msg || typeof msg !== "object" || Array.isArray(msg) || typeof msg.method !== "string") {
      return fail(msg && msg.id !== undefined ? msg.id : null, -32600, "Invalid Request");
    }
    const { id, method, params } = msg;
    if (id === undefined || id === null) return null; // notifications get no reply
    switch (method) {
      case "initialize": {
        const v = params?.protocolVersion;
        return reply(id, {
          protocolVersion: VERSIONS.includes(v) ? v : "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "tallao-docs", version },
        });
      }
      case "ping":
        return reply(id, {});
      case "tools/list":
        return reply(id, { tools });
      case "tools/call": {
        if (!params || typeof params.name !== "string") return fail(id, -32602, "Invalid params: name is required");
        if (params.name === uxTool.name) return runUxCheck(params.arguments, { cwd, root }).then((r) => reply(id, r));
        const cli = callCliTool(params.name, params.arguments, { cwd, root, data });
        return reply(id, cli ?? callTool(params.name, params.arguments, data, root));
      }
      default:
        return fail(id, -32601, `Method not found: ${method}`);
    }
  };
}

function parse(line) {
  try {
    return { msg: JSON.parse(line) };
  } catch {
    return { error: { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } } };
  }
}

async function safe(handle, msg) {
  try {
    return await handle(msg);
  } catch (e) {
    log(e);
    return { jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32603, message: "Internal error" } };
  }
}

function serveStdio(handle) {
  const send = (m) => m && process.stdout.write(JSON.stringify(m) + "\n");
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line) => {
    if (!line.trim()) return;
    const { msg, error } = parse(line);
    if (error) send(error);
    else void safe(handle, msg).then(send);
  });
  rl.on("close", () => process.exit(0));
}

/** True for an Origin a page on this machine sends; any other is refused (DNS rebinding). */
export const localOrigin = (origin) => !origin || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

/** The HTTP server (not listening yet): POST /mcp takes one message or a batch. */
export function createHttpServer(handle) {
  return http.createServer((req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(body === undefined ? "" : JSON.stringify(body));
    };
    if (new URL(req.url ?? "/", "http://x").pathname !== "/mcp") return json(404, { error: "Not found: POST /mcp" });
    if (!localOrigin(req.headers.origin)) return json(403, { error: "Origin not allowed" });
    if (req.method !== "POST") {
      res.writeHead(405, { allow: "POST" });
      return res.end();
    }
    let body = "";
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        json(413, { error: "Body too large" });
        req.destroy();
      } else body += chunk;
    });
    req.on("end", async () => {
      if (res.writableEnded) return;
      const { msg, error } = parse(body);
      if (error) return json(400, error.error ? error : error);
      const replies = (await Promise.all((Array.isArray(msg) ? msg : [msg]).map((m) => safe(handle, m)))).filter(Boolean);
      if (!replies.length) return json(202);
      json(200, Array.isArray(msg) ? replies : replies[0]);
    });
  });
}

/** Starts the server: `argv` holds the options after `tallao mcp` (`--http [port]`, `--host <address>`). */
export function main(argv) {
  if (!fs.existsSync(path.join(ROOT, "docs", "gen", "components.json"))) log("docs/gen/components.json missing, generating it");
  let handle;
  try {
    handle = createHandler();
  } catch (e) {
    log(e instanceof Error ? e.message : e);
    process.exit(1);
  }
  const at = argv.indexOf("--http");
  if (at >= 0) {
    const next = argv[at + 1];
    const port = next && /^\d+$/.test(next) ? Number(next) : DEFAULT_PORT;
    const h = argv.indexOf("--host");
    const host = h >= 0 && argv[h + 1] ? argv[h + 1] : "127.0.0.1";
    createHttpServer(handle).listen(port, host, () => log(`MCP over HTTP at http://${host}:${port}/mcp`));
  } else serveStdio(handle);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
