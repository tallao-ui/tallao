import fs from "node:fs";

import { render, screen } from "@testing-library/svelte";

import { axeViolations } from "../axe";
import AgentDesks from "../fixtures/AgentDesks.svelte";
import AgentDesksEs from "../fixtures/AgentDesksEs.svelte";

const caption = (id: string) =>
  screen.getByTestId(id).querySelector("figcaption")!.textContent?.replace(/\s+/g, " ").trim();
const desk = (id: string) => screen.getByTestId(id).querySelector("figure.ta-desk")!;

describe("AgentDesk", () => {
  it("is a figure whose caption says the name and the state in words", () => {
    render(AgentDesks);
    expect(caption("idle")).toBe("Atlas Idle");
    expect(caption("working")).toBe("Scout Working");
    expect(caption("waiting")).toBe("Quill Waiting for approval 3 waiting for approval");
    expect(caption("failed")).toBe("Rook Last run failed");
    expect(caption("blocked")).toBe("Iris A write was blocked");
    expect(caption("done")).toBe("Juno Finished");
    expect(caption("offline")).toBe("Vega Switched off");
    // The drawing is decoration: only the caption is read.
    for (const id of ["idle", "waiting", "failed"]) {
      expect(desk(id).querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    }
    expect(screen.getByTestId("waiting").querySelector(".ta-desk-bubble")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("never says the state by colour alone: a lamp of its own shape and a screen glyph", () => {
    render(AgentDesks);
    const lamp = (id: string) => desk(id).querySelector(".ta-light")!.getAttribute("data-status");
    expect(lamp("working")).toBe("live");
    expect(lamp("waiting")).toBe("warn");
    expect(lamp("failed")).toBe("down");
    expect(lamp("done")).toBe("ok");
    const glyph = (id: string) => desk(id).querySelector(".ta-desk-glyph")!.innerHTML.replace(/<!---->/g, "");
    const glyphs = ["working", "waiting", "failed", "blocked", "done"].map(glyph);
    expect(new Set(glyphs).size).toBe(5);
    expect(glyph("idle").trim()).toBe("");
  });

  it("draws the hands only where they are: typing, or one up while waiting", () => {
    render(AgentDesks);
    expect(desk("working").querySelectorAll(".ta-desk-hand")).toHaveLength(2);
    expect(desk("waiting").querySelectorAll(".ta-desk-hand")).toHaveLength(1);
    expect(desk("idle").querySelectorAll(".ta-desk-hand")).toHaveLength(0);
    expect(screen.getByTestId("waiting").querySelector(".ta-desk-bubble")!.textContent).toBe("3");
  });

  it("takes a look, a tone, a size, its own word, children and rest props", () => {
    render(AgentDesks);
    expect(desk("working").getAttribute("data-look")).toBe("headphones");
    expect((desk("working") as HTMLElement).style.getPropertyValue("--ta-desk-tone")).toContain("--ta-series-2");
    expect(desk("done").classList.contains("ta-desk--sm")).toBe(true);
    expect(desk("offline").classList.contains("ta-desk--lg")).toBe(true);
    const custom = desk("custom");
    expect(custom.getAttribute("data-agent")).toBe("a1");
    expect(custom.classList.contains("mine")).toBe(true);
    expect(caption("custom")).toBe("Nova Writing the weekly report 4 runs today");
    expect(screen.getByTestId("extra").closest("figcaption")).not.toBeNull();
  });

  it("reads its words from the labels", () => {
    render(AgentDesksEs);
    expect(caption("waiting")).toBe("Quill Espera aprobación");
    expect(caption("blocked")).toBe("Iris Le bloquearon una escritura");
  });

  it("has no axe violations", async () => {
    const { container } = render(AgentDesks);
    expect(await axeViolations(container)).toEqual([]);
  });

  it("its loops run only at the full motion level", () => {
    const css = fs.readFileSync("src/lib/components/agent-desk.svelte", "utf8");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(':global([data-tallao-motion="calm"]) .ta-desk-bubble');
    expect(css).toContain(':global([data-tallao-motion="calm"]) .ta-desk-hand');
    expect(css).toContain(':global([data-tallao-motion="reduce"]) .ta-desk--failed .ta-desk-head');
  });
});
