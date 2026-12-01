/**
 * Avatar's fallback: white initials on hsl(<tone> S L), the tone being any hue from 0 to 359
 * (derived from the name). White must reach 4.5:1 (WCAG 1.4.3) on every one of them. The
 * saturation and lightness are read from avatar.svelte itself, so the test follows the CSS.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const source = readFileSync(join(import.meta.dirname, "..", "..", "src", "lib", "components", "avatar.svelte"), "utf8");

/** hsl → sRGB channels 0–255, rounded as the browser paints them. */
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
  };
  return [f(0), f(8), f(4)];
}

function luminance([r, g, b]: [number, number, number]) {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

const contrastWithWhite = (rgb: [number, number, number]) => 1.05 / (luminance(rgb) + 0.05);

describe("Avatar contrast", () => {
  it("draws white initials", () => {
    expect(source).toMatch(/\.ta-avatar\s*\{[^}]*\bcolor:\s*white;/);
  });

  it("white reaches 4.5:1 on the fill of every hue from 0 to 359", () => {
    const fill = /background:\s*hsl\(var\(--ta-avatar-tone\)\s+([\d.]+)%\s+([\d.]+)%\)/.exec(source);
    expect(fill, "the avatar's fill is hsl(var(--ta-avatar-tone) S% L%)").not.toBeNull();
    const [s, l] = [Number(fill![1]) / 100, Number(fill![2]) / 100];
    const failing: string[] = [];
    for (let hue = 0; hue < 360; hue++) {
      const ratio = contrastWithWhite(hslToRgb(hue, s, l));
      if (ratio < 4.5) failing.push(`${hue}: ${ratio.toFixed(2)}:1`);
    }
    expect(failing).toEqual([]);
  });
});
