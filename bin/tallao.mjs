#!/usr/bin/env node
// The `tallao` command. `tallao mcp` starts the docs MCP server over stdio and `tallao ux` runs the
// browser inspector (ux/inspect.mjs); every other command lives in scripts/cli.mjs
// (`tallao --help` lists them).
const [cmd] = process.argv.slice(2);

if (cmd === "mcp") {
  const { main } = await import("../scripts/mcp-server.mjs");
  main(process.argv.slice(3));
} else if (cmd === "ux") {
  const missing = [];
  for (const dep of ["playwright-core", "axe-core"]) {
    try {
      await import(dep);
    } catch {
      missing.push(dep);
    }
  }
  if (missing.length) {
    process.stderr.write(`tallao ux needs ${missing.join(" and ")}: pnpm add -D ${missing.join(" ")}\n`);
    process.exitCode = 2;
  } else {
    process.argv.splice(2, 1);
    await import("../ux/inspect.mjs");
  }
} else {
  const { run } = await import("../scripts/cli.mjs");
  process.exitCode = run(process.argv.slice(2), {
    cwd: process.cwd(),
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s),
  });
}
