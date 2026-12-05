#!/usr/bin/env node
// The `tallao` command. `tallao mcp` starts the docs MCP server over stdio; every other command
// lives in scripts/cli.mjs (`tallao --help` lists them).
const [cmd] = process.argv.slice(2);

if (cmd === "mcp") {
  const { main } = await import("../scripts/mcp-server.mjs");
  main(process.argv.slice(3));
} else {
  const { run } = await import("../scripts/cli.mjs");
  process.exitCode = run(process.argv.slice(2), {
    cwd: process.cwd(),
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s),
  });
}
