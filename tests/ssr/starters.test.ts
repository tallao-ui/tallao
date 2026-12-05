/**
 * Starters (`starters/`) are generated from the demos by `pnpm starters`. This keeps them from
 * going stale and proves each one builds and renders against the package's own entry points
 * (`tallao`, `tallao/motion` are aliased to the source in vitest.config.js).
 */
import fs from "node:fs";
import { render } from "svelte/server";

// @ts-expect-error a plain Node script, with no type declarations
import { STARTERS, generate, isCurrent, toStarter } from "../../scripts/starters.mjs";

import Agent from "../../starters/agent.svelte";
import Admin from "../../starters/admin.svelte";
import Dashboard from "../../starters/dashboard.svelte";

type Entry = { name: string; title: string; description: string; file: string; components: string[] };

describe("starters", () => {
  it("are up to date with the demos (run `pnpm starters` if this fails)", () => {
    expect(isCurrent()).toBe(true);
  });

  it("import only from the package", () => {
    const files = generate() as Record<string, string>;
    for (const st of STARTERS as { name: string }[]) {
      const code = files[`starters/${st.name}.svelte`];
      expect(code, st.name).not.toMatch(/\$lib/);
      expect(code, st.name).not.toMatch(/from "\.{1,2}\//);
      expect(code, st.name).toMatch(/from "tallao"/);
      expect(code.startsWith(`<!-- tallao starter "${st.name}"`)).toBe(true);
    }
  });

  it("refuses a demo that imports something the package does not export", () => {
    expect(() => toStarter('<script>import X from "./X.svelte";</script>', { name: "x", source: "src/X.svelte" })).toThrow(/no package entry point/);
  });

  it("index.json lists each starter with the components it uses", () => {
    const index = JSON.parse(fs.readFileSync("starters/index.json", "utf8")) as Entry[];
    expect(index.map((s) => s.name)).toEqual(["agent", "admin", "dashboard"]);
    const exported = new Set([...fs.readFileSync("src/lib/components/index.ts", "utf8").matchAll(/export \{ default as (\w+)/g)].map((m) => m[1]));
    for (const s of index) {
      expect(s.components.length, s.name).toBeGreaterThan(5);
      for (const c of s.components) if (c !== "toast") expect(exported.has(c), `${s.name}: ${c}`).toBe(true);
    }
    expect(index[0].components).toContain("ApprovalCard");
    expect(index[2].components).toContain("DashboardGrid");
  });

  it("render on the server", () => {
    expect(render(Agent).body).toContain("Publish the patch 1.2 notes");
    expect(render(Admin).body).toContain("<table");
    const dash = render(Dashboard).body;
    expect(dash).toContain("Matches analysed");
    expect(dash).toContain("Win rate by patch");
  });
});
