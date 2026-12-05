import fs from "node:fs";

import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";

import { originFrom } from "$lib/internal/position";
import { blurSwap, viewTransition } from "$lib/motion";
import { toast, toasts } from "$lib/toast.svelte";

import MotionPolish from "../fixtures/MotionPolish.svelte";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function systemReduces(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduce && query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} }));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  toast.dismiss();
});

describe("motion tokens", () => {
  it("distance, blur and scale are tokens, and both reduced-motion blocks set them to no movement", () => {
    const css = fs.readFileSync("src/lib/tokens.css", "utf8");
    expect(css).toContain("--ta-motion-distance: 8px;");
    expect(css).toContain("--ta-motion-blur: 4px;");
    expect(css).toContain("--ta-motion-scale: 0.96;");
    expect(css.match(/--ta-motion-distance: 0px;/g)).toHaveLength(2);
    expect(css.match(/--ta-motion-blur: 0px;/g)).toHaveLength(2);
    expect(css.match(/--ta-motion-scale: 1;/g)).toHaveLength(2);
  });

  it("menus and popovers grow from their trigger by --ta-motion-scale", () => {
    for (const name of ["popover", "dropdown-menu", "context-menu", "combobox"]) {
      const src = fs.readFileSync(`src/lib/components/${name}.svelte`, "utf8");
      expect(src, name).toContain("transform-origin: var(--ta-anchor-origin, center)");
      expect(src, name).toContain("scale(var(--ta-motion-scale, 0.96))");
      expect(src, name).not.toContain("translateY(-2px)");
    }
  });
});

describe("blurSwap", () => {
  it("blurs and scales out of the way and sharpens in; nothing moves under reduced motion", () => {
    systemReduces(false);
    const el = document.createElement("span");
    const t = blurSwap(el, { blur: 6, scale: 0.9 }, { direction: "in" });
    expect(t.duration).toBe(180);
    expect(t.css!(0.5, 0.5)).toBe("opacity: 0.5; filter: blur(3px); transform: scale(0.95)");
    expect(t.css!(1, 0)).toContain("blur(0px)");
    // Without values, the tokens' defaults.
    expect(blurSwap(el, {}, { direction: "out" }).css!(0, 1)).toBe("opacity: 0; filter: blur(4px); transform: scale(0.96)");
    systemReduces(true);
    expect(blurSwap(el).duration).toBe(0);
  });
});

describe("viewTransition with a direction", () => {
  const vt = () => document as unknown as { startViewTransition?: unknown };
  afterEach(() => delete vt().startViewTransition);

  it("marks <html> with the direction during the transition and clears it after", async () => {
    systemReduces(false);
    const seen: (string | null)[] = [];
    vt().startViewTransition = (cb: () => void) => {
      seen.push(document.documentElement.getAttribute("data-ta-view-transition"));
      seen.push(document.documentElement.style.getPropertyValue("--ta-vt-duration"));
      cb();
      return { finished: Promise.resolve(), ready: Promise.resolve() };
    };
    await viewTransition(() => {}, { direction: "back", duration: 300 });
    expect(seen).toEqual(["back", "300ms"]);
    expect(document.documentElement.hasAttribute("data-ta-view-transition")).toBe(false);
    expect(document.documentElement.style.getPropertyValue("--ta-vt-duration")).toBe("");

    // Without a direction it stays the browser's cross-fade: no attribute.
    seen.length = 0;
    await viewTransition(() => {});
    expect(seen[0]).toBeNull();
  });

  it("base.css slides both ways, mirrors right to left, and keeps still under reduced motion", () => {
    const css = fs.readFileSync("src/lib/base.css", "utf8");
    expect(css).toContain('html[data-ta-view-transition="forward"]::view-transition-new(root)');
    expect(css).toContain('html[data-ta-view-transition="back"]::view-transition-old(root)');
    expect(css).toContain('html[data-ta-view-transition][dir="rtl"]');
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {\n  html[data-ta-theme-transition]"));
    expect(reduced.slice(0, 600)).toContain("html[data-ta-view-transition]::view-transition-new(root)");
  });
});

describe("anchored panels grow from their trigger", () => {
  it("the origin is the panel edge facing the trigger, in line with its centre and kept inside", () => {
    const panel = document.createElement("div");
    Object.defineProperty(panel, "offsetWidth", { value: 200 });
    Object.defineProperty(panel, "offsetHeight", { value: 120 });
    const trigger = { left: 100, top: 50, width: 40, height: 20 };
    // Below the trigger, panel's left edge at x = 90: the trigger centre (120) is 30px in.
    expect(originFrom(trigger, 90, 76, panel, "bottom")).toBe("30px 0");
    expect(originFrom(trigger, 90, -76, panel, "top")).toBe("30px 100%");
    expect(originFrom(trigger, 150, 0, panel, "right")).toBe("0 60px");
    expect(originFrom(trigger, -110, 40, panel, "left")).toBe("100% 20px");
    // A trigger past the panel's end: clamped to the edge.
    expect(originFrom({ ...trigger, left: 600 }, 90, 76, panel, "bottom")).toBe("200px 0");
  });
});

describe("Tooltip group", () => {
  it("after one shows, the next opens at once with no fade; skipDelay={0} opts out", async () => {
    render(MotionPolish);
    const tip = (name: string) => document.getElementById(screen.getByRole("button", { name }).getAttribute("aria-describedby")!)!;
    const bold = screen.getByRole("button", { name: "B" });
    await fireEvent.pointerEnter(bold);
    await wait(50);
    expect(tip("B").classList.contains("ta-tooltip--open")).toBe(false);
    await wait(420);
    expect(tip("B").classList.contains("ta-tooltip--open")).toBe(true);
    expect(tip("B").classList.contains("ta-tooltip--instant")).toBe(false);

    await fireEvent.pointerLeave(bold);
    await fireEvent.pointerEnter(screen.getByRole("button", { name: "I" }));
    await tick();
    expect(tip("I").classList.contains("ta-tooltip--open")).toBe(true);
    expect(tip("I").classList.contains("ta-tooltip--instant")).toBe(true);

    await fireEvent.pointerLeave(screen.getByRole("button", { name: "I" }));
    await fireEvent.pointerEnter(screen.getByRole("button", { name: "U" }));
    await tick();
    expect(tip("U").classList.contains("ta-tooltip--open")).toBe(false);
  });
});

describe("stacked Toaster", () => {
  it("piles cards behind the newest, hides those past visibleToasts, fans out and holds every clock on hover", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    render(MotionPolish);
    toast("one", { duration: 1000 });
    toast("two", { duration: 1000 });
    toast("three", { duration: 1000 });
    await tick();
    const region = document.querySelector(".ta-toaster")!;
    const cards = [...document.querySelectorAll<HTMLElement>(".ta-toast")];
    expect(region.classList.contains("ta-toaster--stacked")).toBe(true);
    expect(cards.map((c) => c.style.getPropertyValue("--ta-stack-depth"))).toEqual(["2", "1", "0"]);
    expect(cards[2].classList.contains("ta-toast--behind")).toBe(false);
    expect(cards[1].classList.contains("ta-toast--behind")).toBe(true);
    // visibleToasts = 2: the oldest waits, out of sight and out of the tab order.
    expect(cards[0].classList.contains("ta-toast--waiting")).toBe(true);
    expect(cards[0].inert).toBe(true);
    expect(cards[1].inert).toBe(false);

    const list = region.querySelector("ol")!;
    await fireEvent.pointerEnter(list);
    expect(region.classList.contains("ta-toaster--expanded")).toBe(true);
    expect(cards[1].classList.contains("ta-toast--behind")).toBe(false);
    vi.advanceTimersByTime(3000);
    expect(toasts).toHaveLength(3);

    await fireEvent.pointerLeave(list);
    expect(region.classList.contains("ta-toaster--expanded")).toBe(false);
    vi.advanceTimersByTime(1100);
    expect(toasts).toHaveLength(0);
  });
});

describe("Skeleton reveal", () => {
  it("is the placeholder while loading (aria-busy) and the content after", async () => {
    const { rerender } = render(MotionPolish, { loading: true });
    const reveal = document.querySelector(".ta-skeleton-reveal")!;
    expect(reveal.getAttribute("aria-busy")).toBe("true");
    expect(reveal.querySelector(".ta-skeleton")).toBeTruthy();
    expect(reveal.textContent).not.toContain("Ana Ruiz");
    await rerender({ loading: false });
    expect(reveal.getAttribute("aria-busy")).toBe("false");
    expect(reveal.textContent).toContain("Ana Ruiz");
  });
});

describe("AvatarGroup proximity", () => {
  it("lifts the faces near the pointer and lets them down when it leaves; not under reduced motion", async () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => (cb(0), 1));
    render(MotionPolish);
    const group = document.querySelector<HTMLElement>(".ta-avatar-group")!;
    expect(group.classList.contains("ta-avatar-group--proximity")).toBe(true);
    const items = [...group.querySelectorAll<HTMLElement>(".ta-avatar-group-item")];
    items.forEach((item, i) => (item.getBoundingClientRect = () => ({ left: i * 30, width: 36, top: 0, height: 36 }) as DOMRect));
    group.dispatchEvent(new MouseEvent("pointermove", { clientX: 18 }));
    expect(items[0].style.getPropertyValue("--ta-lift")).toBe("1.000");
    expect(Number(items[1].style.getPropertyValue("--ta-lift"))).toBeLessThan(1);
    expect(items[2].style.getPropertyValue("--ta-lift")).toBe("0.000");
    group.dispatchEvent(new MouseEvent("pointerleave"));
    expect(items[0].style.getPropertyValue("--ta-lift")).toBe("");

    systemReduces(true);
    group.dispatchEvent(new MouseEvent("pointermove", { clientX: 18 }));
    expect(items[0].style.getPropertyValue("--ta-lift")).toBe("");
  });
});
