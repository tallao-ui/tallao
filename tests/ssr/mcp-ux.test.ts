import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error a plain Node script, with no type declarations
import { createHandler } from "../../scripts/mcp-server.mjs";
// @ts-expect-error a plain Node script, with no type declarations
import { runUxCheck, uxArgv } from "../../scripts/mcp-ux.mjs";

type Argv = { argv?: string[]; error?: string };
const cwd = path.resolve(".");

describe("ux_check", () => {
  it("is listed with the other tools", () => {
    const reply = createHandler()({ jsonrpc: "2.0", id: 1, method: "tools/list" }) as { result: { tools: { name: string; inputSchema: { required: string[] } }[] } };
    const tool = reply.result.tools.find((t) => t.name === "ux_check");
    expect(tool?.inputSchema.required).toEqual(["urls"]);
  });

  it("takes pages on this machine and site paths with serve", () => {
    const a: Argv = uxArgv({ urls: ["http://localhost:5173/", "http://127.0.0.1:4321/x", "http://[::1]:3000"], scope: "main" }, cwd);
    expect(a.error).toBeUndefined();
    expect(a.argv).toEqual(expect.arrayContaining(["--url", "http://localhost:5173/", "--scope", "main", "--dir", path.join(cwd, "ux")]));
    const b: Argv = uxArgv({ urls: ["/", "/settings"], serve: "docs" }, cwd);
    expect(b.error).toBeUndefined();
    expect(b.argv?.slice(0, 2)).toEqual(["--serve", path.join(cwd, "docs")]);
  });

  it("refuses other hosts, folders outside the project, and too many pages", () => {
    expect(uxArgv({ urls: [] }, cwd).error).toMatch(/required/);
    expect(uxArgv({ urls: ["https://example.com/"] }, cwd).error).toMatch(/this machine/);
    expect(uxArgv({ urls: ["http://localhost.evil.example/"] }, cwd).error).toMatch(/this machine/);
    expect(uxArgv({ urls: ["file:///etc/passwd"] }, cwd).error).toMatch(/this machine/);
    expect(uxArgv({ urls: ["//evil.example/"], serve: "docs" }, cwd).error).toMatch(/site paths/);
    expect(uxArgv({ urls: ["/"], serve: "../" }, cwd).error).toMatch(/inside the project/);
    expect(uxArgv({ urls: ["http://localhost/"], dir: "../elsewhere" }, cwd).error).toMatch(/inside the project/);
    expect(uxArgv({ urls: Array(11).fill("http://localhost/") }, cwd).error).toMatch(/At most 10/);
  });

  it("answers a bad call as a tool error, without opening a browser", async () => {
    const r: { isError?: boolean } = await runUxCheck({ urls: ["https://example.com/"] }, { cwd, root: cwd });
    expect(r.isError).toBe(true);
  });
});
