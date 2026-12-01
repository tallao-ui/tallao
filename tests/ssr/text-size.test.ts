/**
 * Text the kit draws is never under 12px (0.75rem): no CSS font-size below it in rem or px, no
 * SVG font-size attribute below it, and no em size under 0.75em (it shrinks its parent's size).
 * A size that scales with something else is clamped with max(0.75rem, …).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dirname, "..", "..", "src", "lib");

/** em sizes that are safe because of the element they sit in, with the reason. */
const EM_ALLOWED = new Set([
  // The unit beside a figure of 3rem or more: 0.35em is at least 16.8px.
  "components/big-number.svelte: 0.35em",
]);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.(svelte|css)$/.test(e.name) ? [join(dir, e.name)] : []
  );
}

function tooSmall(where: string, value: string): boolean {
  const v = value.trim();
  // max(0.75rem, …) or clamp(0.75rem, …): the floor is what matters.
  const floor = /^(?:max|clamp)\(\s*([^,]+),/.exec(v);
  if (floor) return tooSmall(where, floor[1]);
  const m = /^([0-9]*\.?[0-9]+)(rem|px|em)?$/.exec(v);
  if (!m) return false; // inherit, var()
  const n = Number(m[1]);
  if (m[2] === "em") return n < 0.75 && !EM_ALLOWED.has(`${where}: ${v}`);
  if (m[2] === "rem") return n < 0.75;
  return n < 12; // px, or a unitless SVG attribute
}

describe("text size", () => {
  it("no font-size in src/lib is under 12px", () => {
    const small: string[] = [];
    for (const file of files(root)) {
      const text = readFileSync(file, "utf8");
      const where = relative(root, file).replaceAll("\\", "/");
      for (const m of text.matchAll(/font-size:\s*([^;}\n]+)/g)) if (tooSmall(where, m[1])) small.push(`${where}: font-size: ${m[1]}`);
      for (const m of text.matchAll(/font-size="([^"]+)"/g)) if (tooSmall(where, m[1])) small.push(`${where}: font-size="${m[1]}"`);
    }
    expect(small).toEqual([]);
  });

  it("a size computed with calc() is clamped to 12px", () => {
    const bare: string[] = [];
    for (const file of files(root)) {
      const where = relative(root, file).replaceAll("\\", "/");
      for (const m of readFileSync(file, "utf8").matchAll(/font-size:\s*calc\(/g)) bare.push(`${where} @${m.index}`);
    }
    expect(bare).toEqual([]);
  });
});
