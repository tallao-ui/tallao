/**
 * The canvas 3D family: DotGlobe, ThinkingOrb, ParticleField, AsciiWake, Metaballs.
 * jsdom has no canvas (tests/setup.ts makes getContext answer null), so these check the markup,
 * the props, the static fallback, the accessible text, that nothing throws without a context,
 * and, with a recording fake 2D context, that the loop draws and obeys the motion level.
 */
import fs from "node:fs";

import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";

import AsciiWake, { ASCII_RAMPS } from "$lib/components/ascii-wake.svelte";
import DotGlobe, { isLand } from "$lib/components/dot-globe.svelte";
import Metaballs from "$lib/components/metaballs.svelte";
import ParticleField from "$lib/components/particle-field.svelte";
import ThinkingOrb from "$lib/components/thinking-orb.svelte";
import { parseTriplet, readColors } from "$lib/internal/canvas3d";
import { setMotionLevel } from "$lib/motion";

import { axeViolations } from "../axe";
import KtgCanvasEs from "../fixtures/KtgCanvasEs.svelte";

/** A 2D context that accepts every call and records the methods and fill styles it got. */
function fakeContext() {
  const calls: string[] = [];
  const fills: string[] = [];
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop() {} });
      if (k === "getImageData") return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (k === "measureText") return () => ({ width: 8 });
      return () => void calls.push(String(k));
    },
    set(t, k, v) {
      t[k] = v;
      if (k === "fillStyle" && typeof v === "string") fills.push(v);
      return true;
    },
  });
  return { ctx, calls, fills };
}

/** Installs the fake context and a manual requestAnimationFrame; `frame()` runs the pending one. */
function withCanvas() {
  const fake = fakeContext();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => fake.ctx) as never);
  let pending: FrameRequestCallback | null = null;
  let clock = 0;
  const raf = vi.fn((cb: FrameRequestCallback) => {
    pending = cb;
    return 1;
  });
  vi.stubGlobal("requestAnimationFrame", raf);
  vi.stubGlobal("cancelAnimationFrame", () => (pending = null));
  const frame = () => {
    const cb = pending;
    pending = null;
    clock += 16;
    cb?.(clock);
  };
  return { ...fake, raf, frame };
}

const POINTS = [
  { lat: 19.4, lon: -99.1, value: 420, label: "Mexico City" },
  { lat: -33.9, lon: 151.2, value: 90, label: "Sydney" },
];
const HUB = { lat: 40.4, lon: -3.7, label: "Madrid" };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.tallaoMotion;
  document.body.innerHTML = "";
});

describe("the shared helpers", () => {
  it("parses token triplets and reads them from the computed style", () => {
    expect(parseTriplet("1 2 3", [0, 0, 0])).toEqual([1, 2, 3]);
    expect(parseTriplet("4, 5, 6", [0, 0, 0])).toEqual([4, 5, 6]);
    expect(parseTriplet("", [7, 8, 9])).toEqual([7, 8, 9]);
    const el = document.createElement("div");
    el.style.setProperty("--ta-accent", "10 20 30");
    document.body.append(el);
    expect(readColors(el).accent).toEqual([10, 20, 30]);
  });
});

describe("DotGlobe", () => {
  it("has a land mask that knows land from sea", () => {
    expect(isLand(40.4, -3.7)).toBe(true); // Madrid
    expect(isLand(23, 10)).toBe(true); // the Sahara
    expect(isLand(-25, 135)).toBe(true); // Australia
    expect(isLand(45, -100)).toBe(true); // the Great Plains
    expect(isLand(30, -40)).toBe(false); // the mid Atlantic
    expect(isLand(0, -150)).toBe(false); // the Pacific
    expect(isLand(-20, 75)).toBe(false); // the Indian Ocean
    expect(isLand(-85, 0)).toBe(true); // Antarctica
  });

  it("with a label: a focusable named image, the keys help and a hidden list of the data", async () => {
    const { container } = render(DotGlobe, {
      label: "Members by region",
      points: POINTS,
      hub: HUB,
      arcs: [{ from: POINTS[0] }, { from: POINTS[1], to: { lat: 35.7, lon: 139.7, label: "Tokyo" } }],
      format: (v: number) => `${v} members`,
    });
    const img = screen.getByRole("img", { name: "Members by region" });
    expect(img.getAttribute("tabindex")).toBe("0");
    expect(document.getElementById(img.getAttribute("aria-describedby")!)?.textContent).toContain("arrow keys");
    const places = screen.getByRole("list", { name: "Places" });
    expect([...places.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Madrid (hub)", "Mexico City: 420 members", "Sydney: 90 members"]);
    const arcs = screen.getByRole("list", { name: "Connections" });
    expect([...arcs.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Mexico City to Madrid", "Sydney to Tokyo"]);
    // No 2D context in jsdom: the static disc stays, nothing claims to be live.
    expect(container.querySelector(".ta-globe-still")).not.toBeNull();
    expect(container.querySelector(".ta-globe")!.hasAttribute("data-live")).toBe(false);
    expect(await axeViolations(container)).toEqual([]);
  });

  it("without a label it is decoration: hidden, not focusable, no lists", () => {
    const { container } = render(DotGlobe, { points: POINTS });
    const stage = container.querySelector(".ta-globe-stage")!;
    expect(stage.getAttribute("aria-hidden")).toBe("true");
    expect(stage.hasAttribute("tabindex")).toBe(false);
    expect(stage.hasAttribute("role")).toBe(false);
    expect(container.querySelector("ul")).toBeNull();
  });

  it("nothing throws without a context, with keys and drags", async () => {
    render(DotGlobe, { label: "Globe", points: POINTS, hub: HUB, arcs: [{ from: POINTS[0] }] });
    const img = screen.getByRole("img");
    for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"]) await fireEvent.keyDown(img, { key });
    await fireEvent.pointerDown(img, { clientX: 10, clientY: 10, pointerId: 1 });
    await fireEvent.pointerMove(img, { clientX: 40, clientY: 20, pointerId: 1 });
    await fireEvent.pointerUp(img, { pointerId: 1 });
  });

  it("with a 2D context it draws, goes live, and the arrow keys are taken", () => {
    const c = withCanvas();
    const { container } = render(DotGlobe, { label: "Globe", points: POINTS, hub: HUB, arcs: [{ from: POINTS[0] }], dotShape: "diamond" });
    flushSync();
    expect(container.querySelector(".ta-globe")!.hasAttribute("data-live")).toBe(true);
    expect(container.querySelector(".ta-globe-still")).toBeNull();
    expect(c.calls).toContain("fill");
    expect(c.calls).toContain("stroke");
    c.frame();
    c.frame();
    const img = screen.getByRole("img");
    const event = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
    img.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    const other = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
    img.dispatchEvent(other);
    expect(other.defaultPrevented).toBe(false);
  });

  it("reads the token colours at start and again when the theme changes", async () => {
    const c = withCanvas();
    // jsdom does not inherit custom properties: answer for the canvas directly.
    let accent = "1 2 3";
    vi.spyOn(window, "getComputedStyle").mockImplementation(
      () => ({ getPropertyValue: (name: string) => (name === "--ta-accent" ? accent : "") }) as unknown as CSSStyleDeclaration
    );
    render(DotGlobe, { points: POINTS });
    flushSync();
    expect(c.fills.some((f) => f.startsWith("rgb(1 2 3"))).toBe(true);
    accent = "4 5 6";
    document.documentElement.dataset.tallaoTheme = "light";
    try {
      await vi.waitFor(() => {
        c.frame();
        expect(c.fills.some((f) => f.startsWith("rgb(4 5 6"))).toBe(true);
      });
    } finally {
      delete document.documentElement.dataset.tallaoTheme;
    }
  });

  it("the motion level: full loops, calm draws once and runs only after a drag, reduce draws once", async () => {
    let c = withCanvas();
    setMotionLevel("full");
    const full = render(DotGlobe, { label: "Globe" });
    flushSync();
    expect(c.raf).toHaveBeenCalled();
    full.unmount();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();

    c = withCanvas();
    setMotionLevel("calm");
    const calm = render(DotGlobe, { label: "Globe" });
    flushSync();
    expect(c.calls).toContain("fill");
    expect(c.raf).not.toHaveBeenCalled();
    await fireEvent.pointerDown(screen.getByRole("img"), { clientX: 0, clientY: 0, pointerId: 1 });
    expect(c.raf).toHaveBeenCalled();
    calm.unmount();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();

    c = withCanvas();
    setMotionLevel("reduce");
    render(DotGlobe, { label: "Globe", hub: HUB, arcs: [{ from: POINTS[0] }] });
    flushSync();
    expect(c.calls).toContain("fill");
    expect(c.raf).not.toHaveBeenCalled();
    await fireEvent.keyDown(screen.getByRole("img"), { key: "ArrowLeft" });
    expect(c.raf).not.toHaveBeenCalled();
  });

  it("speaks Spanish under setLabels(es), and so do the orb and the loader", () => {
    render(KtgCanvasEs);
    expect(screen.getByRole("list", { name: "Lugares" }).textContent).toContain("Madrid (centro)");
    expect(screen.getByRole("list", { name: "Conexiones" }).textContent).toBe("De Ciudad de México a Madrid");
    expect(screen.getByRole("img", { name: "Miembros" })).toBeTruthy();
    expect(screen.getAllByRole("status").map((s) => s.textContent?.trim())).toEqual(["Escuchando", "Cargando"]);
  });
});

describe("ThinkingOrb", () => {
  it("is decoration with an optional polite status for screen readers", async () => {
    const { container, rerender } = render(ThinkingOrb, { state: "thinking", size: 120, status: "Reading the server" });
    const root = container.querySelector(".ta-orb") as HTMLElement;
    expect(root.dataset.state).toBe("thinking");
    expect(root.style.getPropertyValue("--ta-orb-size")).toBe("120px");
    expect(container.querySelector(".ta-orb-stage")!.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("Reading the server");
    expect(container.querySelector(".ta-orb-still")).not.toBeNull();
    expect(await axeViolations(container)).toEqual([]);
    await rerender({ state: "speaking", status: undefined, announce: true });
    expect(screen.getByRole("status").textContent).toBe("Speaking");
    await rerender({ announce: false });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("draws every state and follows the level and the pointer without throwing", async () => {
    const c = withCanvas();
    const { container, rerender } = render(ThinkingOrb, { state: "idle" });
    flushSync();
    expect(container.querySelector(".ta-orb")!.hasAttribute("data-live")).toBe(true);
    for (const state of ["thinking", "speaking", "listening", "idle"] as const) {
      await rerender({ state, level: 0.7 });
      c.frame();
    }
    await fireEvent.pointerMove(window, { clientX: 20, clientY: 30 });
    c.frame();
    expect(c.calls).toContain("arc");
  });

  it("under calm it does not loop by itself, and the pointer wakes it", async () => {
    const c = withCanvas();
    setMotionLevel("calm");
    render(ThinkingOrb, { state: "idle" });
    flushSync();
    // The first wake (mount) runs out; then no frame is asked for until the pointer comes.
    vi.spyOn(performance, "now").mockReturnValue(1e9);
    c.frame();
    c.raf.mockClear();
    await fireEvent.pointerMove(window, { clientX: 500, clientY: 500 });
    expect(c.raf).toHaveBeenCalled();
  });
});

describe("ParticleField", () => {
  it("is hidden decoration that fills its parent and lets clicks through", () => {
    const css = fs.readFileSync("src/lib/components/particle-field.svelte", "utf8");
    expect(css).toMatch(/\.ta-particles \{[^}]*position: absolute;[^}]*inset: 0;[^}]*pointer-events: none;/);
    const host = document.createElement("section");
    document.body.append(host);
    render(ParticleField, { target: host, props: { shape: "sphere", "data-testid": "field" } });
    const root = screen.getByTestId("field");
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.dataset.shape).toBe("sphere");
    expect(root.hasAttribute("data-live")).toBe(false);
  });

  it("every shape draws, the pointer scatters and a press sends a wave, without throwing", async () => {
    const c = withCanvas();
    const host = document.createElement("section");
    document.body.append(host);
    const { rerender } = render(ParticleField, { target: host, props: { shape: "none", count: 60 } });
    flushSync();
    for (const shape of ["sphere", "ring", "grid", "text", "none"] as const) {
      await rerender({ shape, text: "KTG", count: 60 });
      c.frame();
    }
    await fireEvent.pointerMove(host, { clientX: 5, clientY: 5 });
    await fireEvent.pointerDown(host, { clientX: 5, clientY: 5 });
    c.frame();
    c.frame();
    await fireEvent.pointerLeave(host);
    expect(c.calls).toContain("rect");
    expect(c.calls).toContain("stroke");
  });

  it("nothing throws without a context", async () => {
    const host = document.createElement("section");
    document.body.append(host);
    render(ParticleField, { target: host, props: { shape: "text", text: "Hi" } });
    await fireEvent.pointerDown(host, { clientX: 5, clientY: 5 });
  });
});

describe("AsciiWake", () => {
  it("is hidden decoration with its shape and glyph set, and four glyph ramps", () => {
    render(AsciiWake, { shape: "torus", glyphs: "binary", "data-testid": "ascii" });
    const root = screen.getByTestId("ascii");
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.dataset.shape).toBe("torus");
    expect(root.dataset.glyphs).toBe("binary");
    expect(Object.keys(ASCII_RAMPS)).toEqual(["classic", "blocks", "dots", "binary"]);
    for (const ramp of Object.values(ASCII_RAMPS)) expect(ramp[0]).toBe(" ");
  });

  it("draws glyphs for every shape and set; the pointer wake and a press ring do not throw", async () => {
    const c = withCanvas();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 200, height: 120, top: 0, left: 0, right: 200, bottom: 120, x: 0, y: 0, toJSON() {} } as DOMRect);
    const { rerender } = render(AsciiWake, { "data-testid": "ascii" });
    flushSync();
    for (const shape of ["cube", "torus", "sphere"] as const) {
      for (const glyphs of ["classic", "blocks", "dots", "binary"] as const) {
        await rerender({ shape, glyphs });
        c.frame();
      }
    }
    expect(c.calls).toContain("fillText");
    const root = screen.getByTestId("ascii");
    await fireEvent.pointerMove(root, { clientX: 20, clientY: 20 });
    await fireEvent.pointerMove(root, { clientX: 60, clientY: 40 });
    await fireEvent.pointerDown(root, { clientX: 60, clientY: 40 });
    c.frame();
    await fireEvent.pointerLeave(root);
  });

  it("nothing throws without a context", async () => {
    render(AsciiWake, { "data-testid": "ascii" });
    const root = screen.getByTestId("ascii");
    await fireEvent.pointerMove(root, { clientX: 20, clientY: 20 });
    await fireEvent.pointerDown(root, { clientX: 20, clientY: 20 });
    expect(root.hasAttribute("data-live")).toBe(false);
  });
});

describe("Metaballs", () => {
  it("as a loader is a status with its label; as decoration it is hidden", async () => {
    const { container, rerender } = render(Metaballs, { loading: true });
    const status = screen.getByRole("status");
    expect(status.textContent?.trim()).toBe("Loading");
    // The server / no-canvas stand-in: circles merged by an SVG filter.
    expect(container.querySelector("svg filter feGaussianBlur")).not.toBeNull();
    expect(container.querySelectorAll("svg circle")).toHaveLength(3);
    expect(await axeViolations(container)).toEqual([]);
    await rerender({ loading: true, label: "Fetching the guild" });
    expect(screen.getByRole("status").textContent?.trim()).toBe("Fetching the guild");
    await rerender({ loading: false });
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelector(".ta-metaballs")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("gives every instance its own filter id", () => {
    render(Metaballs, {});
    render(Metaballs, { loading: true });
    const ids = [...document.querySelectorAll("filter")].map((f) => f.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("traces the contour on a 2D context; a loader keeps moving under calm, decoration does not", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 96, height: 96, top: 0, left: 0, right: 96, bottom: 96, x: 0, y: 0, toJSON() {} } as DOMRect);
    let c = withCanvas();
    setMotionLevel("calm");
    const loader = render(Metaballs, { loading: true });
    flushSync();
    expect(c.calls).toContain("lineTo");
    expect(c.raf).toHaveBeenCalled();
    loader.unmount();
    vi.unstubAllGlobals();

    c = withCanvas();
    render(Metaballs, { count: 3 });
    flushSync();
    expect(c.calls).toContain("fill");
    expect(c.raf).not.toHaveBeenCalled();
  });

  it("the stand-in's loader animation stops under reduced motion", () => {
    const css = fs.readFileSync("src/lib/components/metaballs.svelte", "utf8");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(':global([data-tallao-motion="reduce"]) .ta-metaballs--loading .ta-metaballs-blob');
  });
});

describe("the whole family", () => {
  it("caps the pixel ratio at 2, pauses off screen and in a hidden tab, and opens with a header comment", () => {
    const src = fs.readFileSync("src/lib/internal/canvas3d.ts", "utf8");
    expect(src).toContain("Math.min(2,");
    expect(src).toContain("IntersectionObserver");
    expect(src).toContain("visibilitychange");
    for (const name of ["dot-globe", "thinking-orb", "particle-field", "ascii-wake", "metaballs"]) {
      const file = fs.readFileSync(`src/lib/components/${name}.svelte`, "utf8");
      expect(file.startsWith("<!--\n  tallao — "), name).toBe(true);
      expect(file, name).toContain("canvasLoop(");
    }
  });

  it("the backing store follows the box with the pixel ratio capped at 2", () => {
    withCanvas();
    vi.stubGlobal("devicePixelRatio", 3);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 100, height: 50, top: 0, left: 0, right: 100, bottom: 50, x: 0, y: 0, toJSON() {} } as DOMRect);
    const { container } = render(AsciiWake, {});
    flushSync();
    const canvas = container.querySelector("canvas")!;
    expect(canvas.width).toBe(200);
    expect(canvas.height).toBe(100);
  });

  it("a hidden tab stops asking for frames", () => {
    const c = withCanvas();
    setMotionLevel("full");
    render(AsciiWake, {});
    flushSync();
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    try {
      document.dispatchEvent(new Event("visibilitychange"));
      c.raf.mockClear();
      c.frame();
      expect(c.raf).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    }
  });
});
