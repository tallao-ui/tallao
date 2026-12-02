import fs from "node:fs";

import { render, screen } from "@testing-library/svelte";

import { axeViolations } from "../axe";
import Instruments from "../fixtures/Instruments.svelte";
import InstrumentsEs from "../fixtures/InstrumentsEs.svelte";

const text = (id: string) => screen.getByTestId(id).textContent?.replace(/\s+/g, " ").trim();

describe("StatusLight", () => {
  it("says the state in a word, with a lamp of its own shape, never by colour alone", () => {
    render(Instruments);
    expect(text("ok")).toBe("OK");
    expect(text("warn")).toBe("Check");
    expect(text("down")).toBe("Down");
    expect(text("unknown")).toBe("Unknown");
    expect(text("live")).toBe("Live");
    const lamp = (id: string) => screen.getByTestId(id).querySelector("svg.ta-light-lamp")!;
    const shape = (id: string) => lamp(id).innerHTML.replace(/<!---->/g, "").replace(/\s+/g, " ");
    expect(new Set(["ok", "warn", "down", "unknown"].map(shape)).size).toBe(4);
    for (const id of ["ok", "warn", "down", "unknown", "live"]) expect(lamp(id).getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByTestId("down").querySelector(".ta-light")!.getAttribute("data-status")).toBe("down");
  });

  it("takes its own words, a size and rest props such as role", () => {
    render(Instruments);
    expect(text("custom")).toBe("2 modules to check");
    expect(screen.getByRole("status").classList.contains("ta-light--sm")).toBe(true);
  });

  it("reads its words from the labels", () => {
    render(InstrumentsEs);
    expect(text("live")).toBe("En vivo");
    expect(text("down")).toBe("Caído");
  });

  it("the live lamp breathes only at the full motion level", () => {
    const css = fs.readFileSync("src/lib/components/status-light.svelte", "utf8");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(':global([data-tallao-motion="calm"]) .ta-light--live .ta-light-lamp circle { animation: none; }');
  });
});

describe("DotMatrix", () => {
  const circles = () => [...screen.getByTestId("dots").querySelectorAll("circle")];
  const lit = (column: number) =>
    circles().filter((c, i) => Math.floor(i / 4) === column && c.classList.contains("ta-dot-matrix-dot--on")).length;

  it("is one image named by its sentence", () => {
    render(Instruments);
    const img = screen.getByRole("img", { name: "Messages per day: busiest 300, today 300" });
    expect(img.querySelectorAll("circle")).toHaveLength(5 * 4);
    expect(img.getAttribute("style")).toContain("--ta-dot-matrix-color: tomato");
  });

  it("lights each column between the quietest and the busiest value; zero lights nothing", () => {
    render(Instruments);
    // From 85 (0.85 of 100) to 300: 100 → 0.28 (one dot, a non-zero value always shows), 200 → 2.1, 150 → 1.2.
    expect([0, 1, 2, 3, 4].map(lit)).toEqual([1, 2, 0, 1, 4]);
    // The latest column carries the cap, on its top lit dot.
    const caps = screen.getByTestId("dots").querySelectorAll(".ta-dot-matrix-dot--cap");
    expect(caps).toHaveLength(1);
    expect(circles().indexOf(caps[0] as SVGCircleElement)).toBe(16);
  });

  it("floor={0} measures from zero", () => {
    render(Instruments, { data: [100, 200, 400], floor: 0 });
    expect([0, 1, 2].map(lit)).toEqual([1, 2, 4]);
  });

  it("an empty or flat series draws without dividing by zero", () => {
    render(Instruments, { data: [] });
    expect(circles()).toHaveLength(0);
  });

  it("a flat series lights every column fully", () => {
    render(Instruments, { data: [50, 50, 50] });
    expect([0, 1, 2].map(lit)).toEqual([4, 4, 4]);
  });
});

describe("the instrument panel styles", () => {
  it("BarList segmented masks its bars into LED segments", () => {
    render(Instruments);
    expect(screen.getByTestId("segmented").classList.contains("ta-barlist--segmented")).toBe(true);
    expect(screen.getByTestId("plain").classList.contains("ta-barlist--segmented")).toBe(false);
    const css = fs.readFileSync("src/lib/components/bar-list.svelte", "utf8");
    expect(css).toMatch(/\.ta-barlist--segmented \.ta-barlist-fill \{[^}]*mask: repeating-linear-gradient/);
  });

  it("chart guide lines read --ta-chart-grid-dash and --ta-chart-grid-width", () => {
    const css = fs.readFileSync("src/lib/internal/chart-figure.svelte", "utf8");
    expect(css).toContain("stroke-dasharray: var(--ta-chart-grid-dash, none)");
    expect(css).toContain("stroke-width: var(--ta-chart-grid-width, 1)");
  });

  it("ta-cut and ta-lock: cut corners with marks, brackets on hover and keyboard focus", () => {
    const css = fs.readFileSync("src/lib/base.css", "utf8");
    expect(css).toContain("corner-shape: bevel round;");
    expect(css).toMatch(/\.ta-cut:not\(\.ta-cut-sm\)::before \{/);
    expect(css).toMatch(/\.ta-lock:hover::before,\s*\.ta-lock:has\(:focus-visible\)::before \{/);
    // The lock answers the person: only "reduce" (or the system with no app choice) stills it.
    expect(css).toContain(':root:not([data-tallao-motion="full"], [data-tallao-motion="calm"]) .ta-lock::before');
  });

  it("has no axe violations", async () => {
    const { container } = render(Instruments);
    expect(await axeViolations(container)).toEqual([]);
  });
});
