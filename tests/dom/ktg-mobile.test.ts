import fs from "node:fs";

import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { flushSync, tick } from "svelte";

import * as staticSound from "$lib/sound";

import { axeViolations } from "../axe";
import KtgMobile from "../fixtures/KtgMobile.svelte";

const state = () => JSON.parse(screen.getByTestId("state").textContent!);
// jsdom has no PointerEvent: a MouseEvent of that type carries clientX just the same.
const pointer = (el: Element, type: string, clientX: number) => fireEvent(el, new MouseEvent(type, { clientX, bubbles: true }));
const reduceMotion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduce && query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} }));

// jsdom neither scrolls nor lays out: scrollTo sets scrollTop, and rows are 36px tall.
const scrollTo = vi.fn(function (this: HTMLElement, options: ScrollToOptions) {
  this.scrollTop = options.top ?? 0;
});
beforeEach(() => {
  scrollTo.mockClear();
  HTMLElement.prototype.scrollTo = scrollTo as unknown as HTMLElement["scrollTo"];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.tallaoMotion;
});

describe("SwipeDeck", () => {
  it("is a focusable named group with visible decision buttons; only the top card is exposed", () => {
    render(KtgMobile);
    const deck = screen.getByRole("group", { name: "Requests" });
    expect(deck.getAttribute("tabindex")).toBe("0");
    expect(deck.getAttribute("aria-keyshortcuts")).toBe("ArrowLeft ArrowRight");
    expect(within(deck).getByText("Request from Kaela")).toBeTruthy();
    const behind = within(deck).getByText("Request from Oskar").parentElement!;
    expect(behind.hasAttribute("inert") || (behind as HTMLElement & { inert?: boolean }).inert).toBe(true);
    expect(behind.getAttribute("aria-hidden")).toBe("true");
    expect(within(deck).getByRole("button", { name: "Reject" })).toBeTruthy();
    expect(within(deck).getByRole("button", { name: "Approve" })).toBeTruthy();
    expect((within(deck).getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("buttons and arrow keys decide, announce, and Undo brings the card back", async () => {
    reduceMotion(true);
    render(KtgMobile);
    const deck = screen.getByRole("group", { name: "Requests" });
    await userEvent.click(within(deck).getByRole("button", { name: "Approve" }));
    expect(state().swiped).toEqual(["Kaela:right"]);
    expect(state().index).toBe(1);
    expect(deck.querySelector('[aria-live="polite"]')!.textContent).toBe("Approve: Kaela. 2 left");
    deck.focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(state().swiped).toEqual(["Kaela:right", "Oskar:left"]);
    expect(within(deck).getByText("Request from Mira")).toBeTruthy();
    await userEvent.click(within(deck).getByRole("button", { name: "Undo" }));
    expect(state().undone).toEqual(["Oskar:left"]);
    expect(state().index).toBe(1);
    expect(deck.querySelector('[aria-live="polite"]')!.textContent).toBe("Undo. 2 left");
  });

  it("shows the empty snippet at the end and moves the focus off the disabled button to the deck", async () => {
    reduceMotion(true);
    render(KtgMobile, { items: ["Kaela"], undo: false });
    const deck = screen.getByRole("group", { name: "Requests" });
    expect(within(deck).queryByRole("button", { name: "Undo" })).toBeNull();
    await userEvent.click(within(deck).getByRole("button", { name: "Reject" }));
    await tick();
    expect(within(deck).getByText("All caught up")).toBeTruthy();
    expect((within(deck).getByRole("button", { name: "Reject" }) as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(deck);
  });

  it("a drag past 30% flies the card out after the animation; a short drag springs back", async () => {
    vi.useFakeTimers();
    render(KtgMobile);
    const card = () => document.querySelector<HTMLElement>(".ta-swipedeck-card--top")!;
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 200 });
    try {
      const first = card();
      await pointer(first, "pointerdown", 100);
      // Under 24px: neither far enough nor a flick.
      await pointer(first, "pointermove", 120);
      expect(first.getAttribute("style")).toMatch(/translateX\(20px\) rotate\(1\.20deg\)/);
      expect(first.querySelector(".ta-swipedeck-hint")!.textContent).toBe("Approve");
      await pointer(first, "pointerup", 120);
      expect(first.getAttribute("style") ?? "").not.toMatch(/translateX/);
      expect(state().swiped).toEqual([]);

      await pointer(first, "pointerdown", 100);
      await pointer(first, "pointermove", 20);
      await pointer(first, "pointerup", 20);
      expect(first.getAttribute("style")).toMatch(/translateX\(-140%\)/);
      expect(state().swiped).toEqual([]);
      await vi.advanceTimersByTimeAsync(220);
      expect(state().swiped).toEqual(["Kaela:left"]);
    } finally {
      delete (HTMLElement.prototype as { offsetWidth?: number }).offsetWidth;
    }
  });

  it("reduced motion: the decision is immediate, with no fly-out", async () => {
    reduceMotion(true);
    render(KtgMobile);
    const deck = screen.getByRole("group", { name: "Requests" });
    deck.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(state().swiped).toEqual(["Kaela:right"]);
    const css = fs.readFileSync("src/lib/components/swipe-deck.svelte", "utf8");
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{[^}]*transition: none/);
  });

  it("has Spanish labels", () => {
    render(KtgMobile, { spanish: true });
    const deck = screen.getByRole("group", { name: "Tarjetas por revisar" });
    expect(within(deck).getByRole("button", { name: "Rechazar" })).toBeTruthy();
    expect(within(deck).getByRole("button", { name: "Deshacer" })).toBeTruthy();
  });
});

describe("WheelPicker", () => {
  it("is an APG spinbutton named by its Field, valued by the option's label", () => {
    render(KtgMobile);
    const wheel = screen.getByRole("spinbutton", { name: "Server region" });
    expect(wheel.getAttribute("aria-valuenow")).toBe("2");
    expect(wheel.getAttribute("aria-valuemin")).toBe("1");
    expect(wheel.getAttribute("aria-valuemax")).toBe("7");
    expect(wheel.getAttribute("aria-valuetext")).toBe("US");
    expect(wheel.querySelector(".ta-wheel-list")!.getAttribute("aria-hidden")).toBe("true");
    // The value is centred on mount.
    expect(wheel.scrollTop).toBe(36);
  });

  it("↑ ↓ Page Up / Down, Home and End move the value; it submits by name", async () => {
    render(KtgMobile);
    const wheel = screen.getByRole("spinbutton", { name: "Server region" });
    wheel.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(state().region).toBe("Asia");
    await userEvent.keyboard("{ArrowUp}");
    expect(wheel.getAttribute("aria-valuetext")).toBe("South America");
    expect(state().region).toBe("sa");
    await userEvent.keyboard("{ArrowDown}");
    expect(state().region).toBe("Asia");
    await userEvent.keyboard("{PageUp}");
    expect(state().region).toBe("Antarctica");
    await userEvent.keyboard("{PageDown}");
    expect(state().region).toBe("US");
    await userEvent.keyboard("{End}");
    expect(state().region).toBe("Antarctica");
    await userEvent.keyboard("{Home}");
    expect(state().region).toBe("EU");
    expect(state().changes).toBe(7);
    const data = new FormData(screen.getByTestId("form") as HTMLFormElement);
    expect(data.get("region")).toBe("EU");
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "smooth" });
  });

  it("a click on a row picks it, and a scroll that settles on a row commits it", async () => {
    vi.useFakeTimers();
    render(KtgMobile);
    const wheel = screen.getByRole("spinbutton", { name: "Server region" });
    await fireEvent.click(within(wheel).getByText("Africa"));
    expect(state().region).toBe("Africa");
    wheel.scrollTop = 36 * 5;
    await fireEvent.scroll(wheel);
    await vi.advanceTimersByTimeAsync(200);
    expect(state().region).toBe("Oceania");
  });

  it("turns the rows on a cylinder, flat under reduced motion (and no smooth scroll)", async () => {
    render(KtgMobile);
    const rows = () => [...screen.getByRole("spinbutton", { name: "Server region" }).querySelectorAll<HTMLElement>(".ta-wheel-item")];
    expect(rows()[0].getAttribute("style")).toMatch(/rotateX\(22\.00deg\)/);
    expect(rows()[1].getAttribute("style")).toMatch(/rotateX\(0\.00deg\)/);
    document.documentElement.dataset.tallaoMotion = "reduce";
    await tick();
    flushSync();
    await vi.waitFor(() => expect(rows()[0].getAttribute("style")).not.toMatch(/rotateX/));
    const wheel = screen.getByRole("spinbutton", { name: "Server region" });
    wheel.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 72, behavior: "auto" });
  });
});

describe("TimeWheel and DateWheel", () => {
  it("TimeWheel is a group named by its Field with hour and minute wheels; the time submits as HH:MM", async () => {
    render(KtgMobile);
    const group = screen.getByRole("group", { name: "Daily reset" });
    const hours = within(group).getByRole("spinbutton", { name: "Hours" });
    expect(hours.getAttribute("aria-valuetext")).toBe("18");
    expect(within(group).getByRole("spinbutton", { name: "Minutes" }).getAttribute("aria-valuetext")).toBe("30");
    hours.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(state().time).toBe("19:30");
    await userEvent.tab();
    await userEvent.keyboard("{Home}");
    expect(state().time).toBe("19:00");
    expect(new FormData(screen.getByTestId("form") as HTMLFormElement).get("reset")).toBe("19:00");
  });

  it("TimeWheel with hour12 shows 1–12 and AM / PM, and keeps the value in 24 hours", async () => {
    render(KtgMobile, { hour12: true });
    const group = screen.getByRole("group", { name: "Daily reset" });
    expect(within(group).getByRole("spinbutton", { name: "Hours" }).getAttribute("aria-valuetext")).toBe("6");
    const period = within(group).getByRole("spinbutton", { name: "AM or PM" });
    expect(period.getAttribute("aria-valuetext")).toBe("PM");
    period.focus();
    await userEvent.keyboard("{Home}");
    expect(state().time).toBe("06:30");
  });

  it("DateWheel: day, month and year wheels; the day is clamped to the month", async () => {
    render(KtgMobile);
    const group = screen.getByRole("group", { name: "Date" });
    const month = within(group).getByRole("spinbutton", { name: "Month" });
    expect(month.getAttribute("aria-valuetext")).toBe("March");
    expect(within(group).getByRole("spinbutton", { name: "Day" }).getAttribute("aria-valuetext")).toBe("31");
    month.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(state().date).toBe("2024-02-29");
    await userEvent.tab();
    await userEvent.keyboard("{ArrowDown}");
    expect(state().date).toBe("2023-02-28");
    expect(new FormData(screen.getByTestId("form") as HTMLFormElement).get("birthday")).toBe("2023-02-28");
  });

  it("has Spanish labels", () => {
    render(KtgMobile, { spanish: true });
    expect(screen.getByRole("group", { name: "Fecha" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "Horas" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "Año" })).toBeTruthy();
  });
});

describe("accessibility", () => {
  it("has no axe violations", async () => {
    const { container } = render(KtgMobile, { hour12: true });
    expect(await axeViolations(container)).toEqual([]);
  });

  it("each component has a 44px coarse-pointer rule", () => {
    for (const file of ["swipe-deck", "wheel-picker"]) {
      expect(fs.readFileSync(`src/lib/components/${file}.svelte`, "utf8"), file).toMatch(/@media \(pointer: coarse\)[\s\S]*2\.75rem/);
    }
  });
});

describe("tallao/sound", () => {
  /** A minimal Web Audio graph that records what it is asked to do. */
  function mockAudio() {
    const log: string[] = [];
    const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
    const node = (kind: string) => ({ kind, connect: vi.fn(), disconnect: vi.fn() });
    const contexts: unknown[] = [];
    class FakeAudioContext {
      state = "suspended";
      currentTime = 1;
      sampleRate = 8000;
      destination = node("destination");
      resume = vi.fn(async () => {
        this.state = "running";
      });
      close = vi.fn(async () => {});
      gains: { gain: ReturnType<typeof param> }[] = [];
      constructor() {
        contexts.push(this);
      }
      createGain() {
        const g = { ...node("gain"), gain: param() };
        this.gains.push(g);
        return g;
      }
      createOscillator() {
        return { ...node("osc"), type: "sine", frequency: param(), start: vi.fn(() => log.push("osc")), stop: vi.fn() };
      }
      createBiquadFilter() {
        return { ...node("filter"), type: "lowpass", frequency: param(), Q: param() };
      }
      createBuffer(_channels: number, length: number) {
        const data = new Float32Array(length);
        return { getChannelData: () => data };
      }
      createBufferSource() {
        return { ...node("noise"), buffer: null, start: vi.fn(() => log.push("noise")), stop: vi.fn() };
      }
    }
    vi.stubGlobal("AudioContext", FakeAudioContext);
    return { log, contexts: contexts as FakeAudioContext[] };
  }

  async function freshSound() {
    vi.resetModules();
    return import("$lib/sound");
  }

  it("is off by default: play() creates no AudioContext", async () => {
    const audio = mockAudio();
    const s = await freshSound();
    expect(s.soundEnabled()).toBe(false);
    s.play("click");
    expect(audio.contexts).toHaveLength(0);
  });

  it("once enabled, every named sound plays from one lazy context, resumed if suspended", async () => {
    const audio = mockAudio();
    const s = await freshSound();
    s.setSoundEnabled(true);
    expect(s.soundEnabled()).toBe(true);
    expect(s.SOUND_NAMES).toHaveLength(12);
    for (const name of s.SOUND_NAMES) {
      const before = audio.log.length;
      s.play(name);
      expect(audio.log.length, name).toBeGreaterThan(before);
    }
    expect(audio.contexts).toHaveLength(1);
    expect(audio.contexts[0].resume).toHaveBeenCalled();
    s.setSoundEnabled(false);
    s.closeSound();
  });

  it("the master volume and the per-call volume multiply; 0 is silent", async () => {
    const audio = mockAudio();
    const s = await freshSound();
    s.setSoundEnabled(true);
    s.setVolume(0.5);
    s.play("tick", { volume: 0.4 });
    const master = audio.contexts[0].gains[0];
    expect(master.gain.value).toBeCloseTo(0.2);
    expect(s.soundVolume()).toBe(0.5);
    const count = audio.log.length;
    s.setVolume(0);
    s.play("tick");
    expect(audio.log.length).toBe(count);
    s.setVolume(7);
    expect(s.soundVolume()).toBe(1);
  });

  it("waits for a user gesture where the browser reports one", async () => {
    const audio = mockAudio();
    const s = await freshSound();
    s.setSoundEnabled(true);
    Object.defineProperty(navigator, "userActivation", { configurable: true, value: { hasBeenActive: false } });
    try {
      s.play("click");
      expect(audio.contexts).toHaveLength(0);
      Object.defineProperty(navigator, "userActivation", { configurable: true, value: { hasBeenActive: true } });
      s.play("click");
      expect(audio.contexts).toHaveLength(1);
    } finally {
      delete (navigator as { userActivation?: unknown }).userActivation;
    }
  });

  it("ignores reduced motion unless asked to respect it", async () => {
    const audio = mockAudio();
    const s = await freshSound();
    s.setSoundEnabled(true);
    document.documentElement.dataset.tallaoMotion = "reduce";
    s.play("success");
    const count = audio.log.length;
    expect(count).toBeGreaterThan(0);
    s.play("success", { respectReducedMotion: true });
    expect(audio.log.length).toBe(count);
    s.setRespectReducedMotion(true);
    s.play("success");
    expect(audio.log.length).toBe(count);
    document.documentElement.dataset.tallaoMotion = "full";
    s.play("success");
    expect(audio.log.length).toBeGreaterThan(count);
  });

  it("the sound attachment plays on a pointer press and on Enter or Space, not on other keys", async () => {
    const audio = mockAudio();
    // The fixture's attachment uses the module the test file imported (not a fresh copy).
    const s = staticSound;
    s.closeSound();
    s.setSoundEnabled(true);
    s.setVolume(0.5);
    s.setRespectReducedMotion(false);
    render(KtgMobile);
    const button = screen.getByRole("button", { name: "Ping" });
    await fireEvent.pointerDown(button);
    const after = audio.log.length;
    expect(after).toBeGreaterThan(0);
    await fireEvent.keyDown(button, { key: "a" });
    expect(audio.log.length).toBe(after);
    await fireEvent.keyDown(button, { key: "Enter" });
    expect(audio.log.length).toBeGreaterThan(after);
    s.setSoundEnabled(false);
    s.closeSound();
  });

  it("imports on the server without touching window and plays nothing there", () => {
    const source = fs.readFileSync("src/lib/sound/index.ts", "utf8");
    // Every browser global is read inside a function, never at the top level.
    const topLevel = source.split("\n").filter((line) => /^(const|let|var)\b/.test(line));
    expect(topLevel.join("\n")).not.toMatch(/window|navigator|AudioContext\(/);
  });
});
