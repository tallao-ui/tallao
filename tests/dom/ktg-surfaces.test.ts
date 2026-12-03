import fs from "node:fs";

import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { compile } from "svelte/compiler";
import { tick } from "svelte";

import ThemeToggle from "$lib/components/theme-toggle.svelte";
import { confetti, depthTransition, pourFrames, themeTransition } from "$lib/motion";
import { axeViolations } from "../axe";
import KtgSurfaces from "../fixtures/KtgSurfaces.svelte";

const root = document.documentElement;
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const rect = (left: number, top: number, width: number, height: number) => () =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;

/** The browser's media queries: reduced motion and a fine pointer. */
function media({ reduce = false, fine = true } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: (query.includes("reduce") && reduce) || (query.includes("pointer: fine") && fine),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
}

const cssOf = (file: string) =>
  compile(fs.readFileSync(file, "utf8"), { filename: file, generate: "client", css: "external" }).css?.code ?? "";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete root.dataset.tallaoMotion;
  delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
  document.querySelectorAll(".ta-confetti-canvas").forEach((c) => c.remove());
});

describe("EdgeLight", () => {
  it("wraps its content with no role, the colour from a token or an rgb triplet", () => {
    media();
    render(KtgSurfaces);
    const edge = screen.getByTestId("edge");
    expect(edge.className).toMatch(/ta-edge/);
    expect(edge.hasAttribute("role")).toBe(false);
    expect(within(edge).getByText("Card")).toBeTruthy();
    expect(edge.style.getPropertyValue("--ta-edge-rgb")).toBe("var(--ta-accent-2)");
    expect(edge.style.getPropertyValue("--ta-edge-reach")).toBe("120px");
    expect(screen.getByTestId("edge-rgb").style.getPropertyValue("--ta-edge-rgb")).toBe("34 211 238");
  });

  it("on a fine pointer at full motion the glow follows the pointer", async () => {
    media();
    render(KtgSurfaces);
    const edge = screen.getByTestId("edge");
    edge.getBoundingClientRect = rect(0, 0, 200, 100);
    await tick();
    expect(edge.className).toMatch(/ta-edge--live/);
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 150, clientY: 50 }));
    await frame();
    expect(edge.style.getPropertyValue("--ta-edge-x")).toBe("150px");
    expect(edge.style.getPropertyValue("--ta-edge-y")).toBe("50px");
    expect(edge.style.getPropertyValue("--ta-edge-near")).toBe("1.000");
    expect(edge.style.getPropertyValue("--ta-edge-angle")).toBe("90.0deg");
  });

  it.each([
    ["calm", { reduce: false, fine: true }, "calm"],
    ["reduce", { reduce: true, fine: true }, undefined],
    ["touch", { reduce: false, fine: false }, undefined],
  ] as const)("under %s it keeps the static edge and tracks nothing", async (_name, q, level) => {
    media(q);
    if (level) root.dataset.tallaoMotion = level;
    render(KtgSurfaces);
    const edge = screen.getByTestId("edge");
    await tick();
    expect(edge.className).not.toMatch(/ta-edge--live/);
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 10, clientY: 10 }));
    await frame();
    expect(edge.style.getPropertyValue("--ta-edge-x")).toBe("");
  });
});

describe("TiltCard", () => {
  it("tilts toward the pointer with a glare, and settles flat when it leaves", async () => {
    media();
    render(KtgSurfaces);
    const tilt = screen.getByTestId("tilt");
    tilt.getBoundingClientRect = rect(0, 0, 200, 100);
    await tick();
    expect(tilt.className).toMatch(/ta-tilt--active/);
    tilt.dispatchEvent(new MouseEvent("pointermove", { clientX: 200, clientY: 0 }));
    await frame();
    expect(tilt.style.getPropertyValue("--ta-tilt-x")).toBe("10.00deg");
    expect(tilt.style.getPropertyValue("--ta-tilt-y")).toBe("10.00deg");
    expect(tilt.style.getPropertyValue("--ta-tilt-glare")).toBe("1");
    tilt.dispatchEvent(new MouseEvent("pointerleave"));
    expect(tilt.style.getPropertyValue("--ta-tilt-x")).toBe("0.00deg");
    expect(tilt.style.getPropertyValue("--ta-tilt-glare")).toBe("0");
  });

  it("keeps links working and the glare out of the way; glare={false} draws none", async () => {
    media();
    render(KtgSurfaces);
    const tilt = screen.getByTestId("tilt");
    const link = within(tilt).getByRole("link", { name: "See plans" });
    link.focus();
    expect(document.activeElement).toBe(link);
    expect(tilt.querySelector(".ta-tilt-glare")!.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByTestId("tilt-flat").querySelector(".ta-tilt-glare")).toBeNull();
    const css = cssOf("src/lib/components/tilt-card.svelte");
    expect(css).toMatch(/\.ta-tilt-glare[^{]*\{[^}]*pointer-events: none/);
    expect(css).toMatch(/focus-visible[^{]*\.ta-tilt-face[^{]*\{\s*transform: none/);
  });

  it("stays flat under reduced motion and on touch screens", async () => {
    for (const q of [{ reduce: true }, { fine: false }]) {
      media(q);
      const view = render(KtgSurfaces);
      const tilt = screen.getByTestId("tilt");
      await tick();
      expect(tilt.className).not.toMatch(/ta-tilt--active/);
      tilt.dispatchEvent(new MouseEvent("pointermove", { clientX: 10, clientY: 10 }));
      await frame();
      expect(tilt.style.getPropertyValue("--ta-tilt-x")).toBe("");
      view.unmount();
    }
    expect(cssOf("src/lib/components/tilt-card.svelte")).toContain("prefers-reduced-motion");
  });
});

describe("GlassBubble", () => {
  it("is a decorative lens over the content, dragged by the pointer inside the box", async () => {
    media();
    const onmove = vi.fn();
    render(KtgSurfaces, { props: { onmove } });
    const bubble = screen.getByTestId("bubble");
    bubble.getBoundingClientRect = rect(100, 100, 300, 200);
    const lens = bubble.querySelector<HTMLElement>(".ta-bubble-lens")!;
    expect(lens.getAttribute("aria-hidden")).toBe("true");
    expect(lens.hasAttribute("tabindex")).toBe(false);
    expect(lens.style.width).toBe("80px");
    expect(lens.style.transform).toBe("translate(10px, 0px)");

    lens.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: 150, clientY: 140, bubbles: true }));
    lens.dispatchEvent(new MouseEvent("pointermove", { clientX: 250, clientY: 200, bubbles: true }));
    await tick();
    expect(screen.getByTestId("pos").textContent).toBe("150,100");
    expect(onmove).toHaveBeenLastCalledWith({ x: 150, y: 100 });
    // Clamped to the box.
    lens.dispatchEvent(new MouseEvent("pointermove", { clientX: 900, clientY: -50, bubbles: true }));
    await tick();
    expect(screen.getByTestId("pos").textContent).toBe("300,0");
    lens.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    lens.dispatchEvent(new MouseEvent("pointermove", { clientX: 120, clientY: 120, bubbles: true }));
    await tick();
    expect(screen.getByTestId("pos").textContent).toBe("300,0");
  });

  it("without the SVG backdrop filter it magnifies an inert copy of the content", async () => {
    render(KtgSurfaces);
    await tick();
    const bubble = screen.getByTestId("bubble");
    const mirror = bubble.querySelector<HTMLElement>(".ta-bubble-mirror")!;
    expect(mirror).toBeTruthy();
    expect(mirror.hasAttribute("inert")).toBe(true);
    expect(mirror.style.transform).toBe("translate(-10px, 0px) scale(2)");
    expect(bubble.querySelector("filter")).toBeNull();
    // The copy sits in the aria-hidden lens: screen readers meet the text once.
    expect(mirror.closest("[aria-hidden='true']")).toBe(bubble.querySelector(".ta-bubble-lens"));
  });
});

describe("Grain", () => {
  it("is a hidden, inert overlay with its opacity, size and blend", () => {
    render(KtgSurfaces);
    const grain = screen.getByTestId("grain");
    expect(grain.getAttribute("aria-hidden")).toBe("true");
    expect(grain.textContent).toBe("");
    expect(grain.style.getPropertyValue("--ta-grain-opacity")).toBe("0.2");
    expect(grain.style.getPropertyValue("--ta-grain-size")).toBe("320px");
    expect(grain.style.getPropertyValue("--ta-grain-blend")).toBe("soft-light");
    expect(grain.style.getPropertyValue("--ta-grain-texture")).toContain("feTurbulence");
    expect(grain.className).toMatch(/ta-grain-layer--animated/);
    expect(grain.className).toMatch(/ta-ambient/);
    expect(screen.getByTestId("grain-still").className).not.toMatch(/animated|ta-ambient/);
  });

  it("the jitter stops at calm and under reduced motion; the same overlay exists as .ta-grain", () => {
    const css = cssOf("src/lib/components/grain.svelte");
    expect(css).toMatch(/pointer-events: none/);
    expect(css).toMatch(/\[data-tallao-motion="calm"\][^{]*\.ta-grain-layer--animated/);
    expect(css).toContain("prefers-reduced-motion");
    const base = fs.readFileSync("src/lib/base.css", "utf8");
    expect(base).toMatch(/\.ta-grain::after \{[\s\S]*?pointer-events: none;[\s\S]*?feTurbulence/);
    expect(base).toMatch(/:root\[data-tallao-motion="calm"\] \.ta-grain--animated::after/);
  });
});

describe("confetti()", () => {
  function fakeCanvas() {
    const ctx = new Proxy({}, { get: (_t, key) => (key === "canvas" ? undefined : () => {}), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  }

  it("draws on a hidden, inert canvas over the page and removes it when stopped", () => {
    media();
    fakeCanvas();
    const ondone = vi.fn();
    const stop = confetti({ from: { x: 10, y: 10 }, count: 5, colors: ["accent", "34 211 238", "gold"], ondone });
    const canvas = document.querySelector<HTMLCanvasElement>(".ta-confetti-canvas")!;
    expect(canvas).toBeTruthy();
    expect(canvas.getAttribute("aria-hidden")).toBe("true");
    expect(canvas.style.pointerEvents).toBe("none");
    expect(canvas.style.position).toBe("fixed");
    stop();
    expect(document.querySelector(".ta-confetti-canvas")).toBeNull();
    expect(ondone).toHaveBeenCalledOnce();
    stop();
    expect(ondone).toHaveBeenCalledOnce();
  });

  it("cleans up by itself when the burst is over, and when the tab is hidden", async () => {
    media();
    fakeCanvas();
    const ondone = vi.fn();
    confetti({ duration: 30, ondone });
    await vi.waitFor(() => expect(ondone).toHaveBeenCalled());
    expect(document.querySelector(".ta-confetti-canvas")).toBeNull();

    const hidden = vi.fn();
    confetti({ ondone: hidden });
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(hidden).toHaveBeenCalledOnce();
    expect(document.querySelector(".ta-confetti-canvas")).toBeNull();
  });

  it("does nothing under reduced motion, but still plays at calm", () => {
    media({ reduce: true });
    fakeCanvas();
    const ondone = vi.fn();
    confetti({ ondone });
    expect(document.querySelector(".ta-confetti-canvas")).toBeNull();
    expect(ondone).toHaveBeenCalledOnce();
    root.dataset.tallaoMotion = "calm";
    const stop = confetti();
    expect(document.querySelector(".ta-confetti-canvas")).toBeTruthy();
    stop();
  });
});

describe("Confetti", () => {
  it("fires when `fire` changes after mount, never on mount", async () => {
    media();
    fakeCanvas2();
    render(KtgSurfaces);
    await tick();
    expect(document.querySelector(".ta-confetti-canvas")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Celebrate" }));
    await tick();
    expect(document.querySelector(".ta-confetti-canvas")).toBeTruthy();
    expect(screen.getByTestId("confetti").hasAttribute("role")).toBe(false);
  });

  function fakeCanvas2() {
    const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  }
});

describe("Switch variant liquid", () => {
  it("switches like the default one, with the liquid class only when asked", async () => {
    render(KtgSurfaces);
    const liquid = screen.getByRole("switch", { name: "Liquid" });
    const plain = screen.getByRole("switch", { name: "Plain" });
    expect(liquid.closest(".ta-switch")!.className).toMatch(/ta-switch--liquid/);
    expect(plain.closest(".ta-switch")!.className).not.toMatch(/ta-switch--liquid/);
    await userEvent.click(liquid);
    expect(liquid.getAttribute("aria-checked")).toBe("true");
    liquid.focus();
    await userEvent.keyboard(" ");
    expect(liquid.getAttribute("aria-checked")).toBe("false");
  });

  it("stretches by moving its edges one after the other, and not under reduced motion", () => {
    const css = cssOf("src/lib/components/switch.svelte");
    expect(css).toMatch(/\.ta-switch--liquid[^{]*\.ta-switch-thumb[^{]*\{[^}]*left var\(--ta-duration-base, 180ms\)[^}]*right var\(--ta-duration-base, 180ms\)[^}]*70ms/);
    const reduced = css.match(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\}\s*\}/)?.[0] ?? "";
    expect(reduced).toMatch(/ta-switch--liquid/);
  });
});

describe("ThemeToggle transition pour", () => {
  type Run = { finished: Promise<void>; ready: Promise<void>; skipTransition: () => void };

  beforeEach(() => {
    localStorage.clear();
    delete root.dataset.tallaoTheme;
  });

  it("reveals the theme with a liquid clip-path from the button, through a View Transition", async () => {
    media();
    vi.stubGlobal("innerWidth", 1000);
    vi.stubGlobal("innerHeight", 600);
    let style = "";
    (document as unknown as { startViewTransition: (cb: () => void) => Run }).startViewTransition = (cb) => {
      style = root.getAttribute("data-ta-theme-transition") ?? "";
      cb();
      return { finished: Promise.resolve(), ready: Promise.resolve(), skipTransition() {} };
    };
    const animate = vi.spyOn(root, "animate");
    render(ThemeToggle, { props: { storageKey: null, transition: "pour" } });
    await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    await vi.waitFor(() => expect(animate).toHaveBeenCalled());
    expect(style).toBe("pour");
    expect(root.dataset.tallaoTheme).toBe("light");
    const [keyframes, options] = animate.mock.calls[0] as [{ clipPath: string[] }, KeyframeAnimationOptions & { pseudoElement: string }];
    expect(options.pseudoElement).toBe("::view-transition-new(root)");
    expect(keyframes.clipPath[0]).toMatch(/^polygon\(/);
    expect(root.hasAttribute("data-ta-theme-transition")).toBe(false);
  });

  it("without View Transitions it switches at once, as before; the default is still the circle", async () => {
    media();
    render(ThemeToggle, { props: { storageKey: null, transition: "pour" } });
    await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(root.dataset.tallaoTheme).toBe("light");
    let style = "";
    (document as unknown as { startViewTransition: (cb: () => void) => Run }).startViewTransition = (cb) => {
      style = root.getAttribute("data-ta-theme-transition") ?? "";
      cb();
      return { finished: Promise.resolve(), ready: Promise.resolve(), skipTransition() {} };
    };
    await themeTransition(() => {}, {});
    expect(style).toBe("circle");
  });

  it("pourFrames: every frame has the same points, the last one covers the viewport", () => {
    const frames = pourFrames(100, 50, 400, { points: 24, frames: 5 });
    expect(frames).toHaveLength(5);
    const counts = frames.map((f) => f.split(",").length);
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBe(24);
    const last = frames[4].match(/-?[\d.]+px -?[\d.]+px/g)!.map((p) => p.split(" ").map(parseFloat));
    for (const [px, py] of last) expect(Math.hypot(px - 100, py - 50)).toBeGreaterThanOrEqual(400);
    const css = fs.readFileSync("src/lib/base.css", "utf8");
    expect(css).toContain('html[data-ta-theme-transition="pour"]::view-transition-new(root)');
  });
});

describe("depthTransition", () => {
  type Run = { finished: Promise<void>; ready: Promise<void>; skipTransition: () => void };

  it("without View Transitions, or under reduced motion, it only runs the update", async () => {
    media();
    const update = vi.fn();
    await depthTransition(update);
    expect(update).toHaveBeenCalledOnce();
    media({ reduce: true });
    const start = vi.fn();
    (document as unknown as { startViewTransition: unknown }).startViewTransition = start;
    await depthTransition(update);
    expect(start).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("marks <html> with the direction and duration for the transition, and clears it after", async () => {
    media();
    let seen = { direction: "", duration: "" };
    let finish!: () => void;
    (document as unknown as { startViewTransition: (cb: () => void) => Run }).startViewTransition = (cb) => {
      seen = { direction: root.getAttribute("data-ta-depth-transition") ?? "", duration: root.style.getPropertyValue("--ta-vt-duration") };
      cb();
      return { finished: new Promise<void>((done) => (finish = done)), ready: Promise.resolve(), skipTransition() {} };
    };
    const update = vi.fn();
    const done = depthTransition(update, { direction: "back", duration: 300 });
    expect(seen).toEqual({ direction: "back", duration: "300ms" });
    expect(update).toHaveBeenCalledOnce();
    finish();
    await done;
    expect(root.hasAttribute("data-ta-depth-transition")).toBe(false);
    expect(root.style.getPropertyValue("--ta-vt-duration")).toBe("");
  });

  it("its CSS uses 3D depth and blur, and stands still under reduced motion", () => {
    const css = fs.readFileSync("src/lib/base.css", "utf8");
    expect(css).toMatch(/html\[data-ta-depth-transition="forward"\]::view-transition-old\(root\)/);
    expect(css).toMatch(/@keyframes ta-vt-depth-recede \{[\s\S]*?perspective\(1200px\) translateZ\(-320px\)[\s\S]*?blur/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?html\[data-ta-depth-transition\]::view-transition-new\(root\)[\s\S]*?animation: none/);
    const motion = fs.readFileSync("src/lib/motion/index.ts", "utf8").split("*/")[0];
    expect(motion).toContain("depthTransition");
    expect(motion).toContain("confetti");
  });
});

describe("accessibility", () => {
  it("has no axe violations", async () => {
    media();
    const { container } = render(KtgSurfaces);
    await tick();
    expect(await axeViolations(container)).toEqual([]);
  });
});
