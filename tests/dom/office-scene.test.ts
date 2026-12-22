import fs from "node:fs";

import { fireEvent, render, screen } from "@testing-library/svelte";

import { pixelPaths, pixelSize } from "$lib/components";

import { axeViolations } from "../axe";
import OfficeScene from "../fixtures/OfficeScene.svelte";
import OfficeSceneEs from "../fixtures/OfficeSceneEs.svelte";

// jsdom has no PointerEvent: without it fireEvent.pointer* loses pointerId, button and clientX.
if (!("PointerEvent" in window)) {
  class PointerEventShim extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  (window as unknown as { PointerEvent: unknown }).PointerEvent = PointerEventShim;
}

const el = (id: string) => screen.getByTestId(id) as HTMLElement;
const source = (name: string) => fs.readFileSync(`src/lib/components/${name}.svelte`, "utf8");

describe("PixelSprite", () => {
  it("turns rows into one path per colour, a run of the same key into one rectangle", () => {
    const paths = pixelPaths(["aab.", ".bbb"]);
    expect([...paths.keys()]).toEqual(["a", "b"]);
    expect(paths.get("a")).toBe("M0 0h2v1h-2z");
    expect(paths.get("b")).toBe("M2 0h1v1h-1zM1 1h3v1h-3z");
    // A frame of a sheet is shifted along it.
    expect(pixelPaths(["a"], 5).get("a")).toBe("M5 0h1v1h-1z");
    expect(pixelSize(["abc", "a"])).toEqual({ width: 3, height: 2 });
  });

  it("draws every frame side by side and leaves out keys with no colour", () => {
    render(OfficeScene);
    const loop = el("loop");
    expect(loop.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 6 2");
    expect(loop.querySelectorAll(".ta-pixel-frame")).toHaveLength(2);
    expect(loop.querySelectorAll(".ta-pixel-frame")[0].querySelectorAll("path")).toHaveLength(2);
    expect(el("unknown-key").querySelectorAll("path")).toHaveLength(1);
    expect(el("still").style.getPropertyValue("--ta-pixel-scale")).toBe("3");
    expect(loop.style.getPropertyValue("--ta-pixel-n")).toBe("2");
    expect(loop.style.getPropertyValue("--ta-pixel-fps")).toBe("6");
  });

  it("plays only when it has frames and may, ambient unless told otherwise", () => {
    render(OfficeScene);
    expect(el("still").classList.contains("ta-pixel--play")).toBe(false);
    expect(el("loop").classList.contains("ta-pixel--play")).toBe(true);
    expect(el("loop").classList.contains("ta-pixel--ambient")).toBe(true);
    expect(el("meaning").classList.contains("ta-pixel--ambient")).toBe(false);
    expect(el("meaning").classList.contains("ta-pixel--flip")).toBe(true);
    expect(el("paused").classList.contains("ta-pixel--play")).toBe(false);
  });

  it("is decoration unless it has a label", () => {
    render(OfficeScene);
    expect(el("loop").getAttribute("aria-hidden")).toBe("true");
    expect(el("loop").getAttribute("role")).toBeNull();
    expect(screen.getByRole("img", { name: "Atlas typing" })).toBe(el("meaning"));
  });

  it("stills ambient loops at calm and every loop at reduce", () => {
    // Each rule names .ta-pixel--play: with .ta-pixel-sheet alone it lost to the rule that starts
    // the loop and the sprite kept moving. jsdom computes no cascade; `pnpm ux pixel-sprite`
    // checks it in a browser.
    const css = source("pixel-sprite");
    expect(css).toMatch(/\[data-tallao-motion="calm"\]\) \.ta-pixel--ambient\.ta-pixel--play \.ta-pixel-sheet/);
    expect(css).toMatch(/\[data-tallao-motion="reduce"\]\) \.ta-pixel--play \.ta-pixel-sheet/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*{\s*\.ta-pixel--play \.ta-pixel-sheet\s*{\s*animation: none/);
  });
});

describe("SpeechBubble", () => {
  it("says its words, with a tone, a tail, an icon and its own attributes", () => {
    render(OfficeScene);
    expect(el("plain").textContent?.trim()).toBe("In the terminal");
    expect(el("plain").className).toContain("ta-bubble--neutral");
    expect(el("plain").className).toContain("ta-bubble--tail-bottom");
    const warn = el("warn");
    expect(warn.getAttribute("data-tone")).toBe("warning");
    expect(warn.className).toContain("ta-bubble--tail-left");
    expect(warn.className).toContain("ta-bubble--pixel");
    expect(warn.className).toContain("ta-bubble--sm");
    expect(warn.className).toContain("ta-bubble--bob");
    expect(warn.querySelector(".ta-bubble-icon svg")).not.toBeNull();
    expect(warn.getAttribute("aria-hidden")).toBe("true");
  });

  it("floats only at the full motion level", () => {
    const css = source("speech-bubble");
    expect(css).toMatch(/\[data-tallao-motion="calm"\]\) \.ta-bubble--bob/);
    expect(css).toMatch(/\[data-tallao-motion="reduce"\]\) \.ta-bubble--bob/);
  });
});

describe("Stage", () => {
  it("is a named group with zoom buttons, the ones that cannot act disabled", () => {
    render(OfficeScene);
    const group = screen.getByRole("group", { name: "The office" });
    expect(group.getAttribute("data-zoom")).toBe("1");
    expect(group.getAttribute("tabindex")).toBe("0");
    expect((screen.getByRole("button", { name: "Zoom in" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Zoom out" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Show all of it" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Atlas started a run").closest(".ta-stage-overlay")).not.toBeNull();
    expect(group.querySelector(".ta-stage-tools")!.classList.contains("ta-stage-tools--bottom")).toBe(true);
    // Without zoom there are no buttons and no tab stop.
    const plain = el("plain-stage").querySelector(".ta-stage-view")!;
    expect(plain.getAttribute("tabindex")).toBeNull();
    expect(el("plain-stage").querySelectorAll("button")).toHaveLength(0);
    expect(plain.getAttribute("aria-label")).toBe("Scene");
  });

  it("zooms with the buttons and the keys, and fits again", async () => {
    render(OfficeScene);
    const group = screen.getByRole("group", { name: "The office" });
    await fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(group.getAttribute("data-zoom")).toBe("1.5");
    expect((group.querySelector(".ta-stage-scene") as HTMLElement).style.getPropertyValue("--ta-stage-scale")).toBe("1.5");
    expect((screen.getByRole("button", { name: "Zoom out" }) as HTMLButtonElement).disabled).toBe(false);
    await fireEvent.keyDown(group, { key: "+" });
    expect(group.getAttribute("data-zoom")).toBe("2.25");
    await fireEvent.keyDown(group, { key: "+" });
    expect(group.getAttribute("data-zoom")).toBe("3");
    expect((screen.getByRole("button", { name: "Zoom in" }) as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.keyDown(group, { key: "0" });
    expect(group.getAttribute("data-zoom")).toBe("1");
    await fireEvent.keyDown(group, { key: "+" });
    await fireEvent.click(screen.getByRole("button", { name: "Show all of it" }));
    expect(group.getAttribute("data-zoom")).toBe("1");
  });

  it("moves a zoomed scene by dragging, and a drag never presses what it started on", async () => {
    const onPress = vi.fn();
    render(OfficeScene, { onPress });
    const group = screen.getByRole("group", { name: "The office" });
    const scene = group.querySelector(".ta-stage-scene") as HTMLElement;
    const desk = screen.getByRole("button", { name: "Atlas" });

    await fireEvent.click(desk);
    expect(onPress).toHaveBeenCalledTimes(1);

    await fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    await fireEvent.pointerDown(desk, { pointerId: 1, button: 0, clientX: 50, clientY: 50 });
    await fireEvent.pointerMove(desk, { pointerId: 1, clientX: 30, clientY: 40 });
    await fireEvent.pointerUp(desk, { pointerId: 1, clientX: 30, clientY: 40 });
    await fireEvent.click(desk);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(scene.style.transform).toMatch(/^translate\(-\d+(\.\d+)?px, -\d+(\.\d+)?px\) scale\(1\.5\)$/);

    // The next click is a click again.
    await fireEvent.click(desk);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("takes Spanish labels", () => {
    render(OfficeSceneEs);
    expect(screen.getByRole("group", { name: "Escena" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Acercar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Alejar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Verla entera" })).toBeTruthy();
  });

  it("has no axe violations", async () => {
    const { container } = render(OfficeScene);
    expect(await axeViolations(container)).toEqual([]);
  });
});
