import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { tick } from "svelte";

import DotMatrix from "$lib/components/dot-matrix.svelte";
import DynamicIsland from "$lib/components/dynamic-island.svelte";
import HubDiagram from "$lib/components/hub-diagram.svelte";
import SegmentCountdown from "$lib/components/segment-countdown.svelte";
import WorldClock from "$lib/components/world-clock.svelte";

import { axeViolations } from "../axe";
import KtgStatus from "../fixtures/KtgStatus.svelte";
import KtgStatusEs from "../fixtures/KtgStatusEs.svelte";

const NOW = Date.parse("2026-12-02T12:00:00Z");

afterEach(() => {
  vi.useRealTimers();
  delete document.documentElement.dataset.tallaoMotion;
});

/** Fake timers that leave Svelte's microtasks alone. */
function fakeClock(at = NOW) {
  vi.useFakeTimers({ now: at, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
}

describe("DynamicIsland", () => {
  it("is a disclosure: the pill toggles the panel, Escape collapses it and returns focus", async () => {
    const user = userEvent.setup();
    render(KtgStatus);
    const pill = screen.getByRole("button", { name: /Deploying/ });
    expect(pill.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(pill.getAttribute("aria-controls")!)!;
    expect(panel.hidden).toBe(true);
    await user.click(pill);
    expect(pill.getAttribute("aria-expanded")).toBe("true");
    expect(panel.hidden).toBe(false);
    expect(screen.getByTestId("expanded").textContent).toBe("true");
    expect(within(panel).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("40");
    within(panel).getByRole("button", { name: "Stop" }).focus();
    await user.keyboard("{Escape}");
    expect(pill.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(pill);
    expect(screen.getByRole("group", { name: "Live activity" })).toBeTruthy();
  });

  it("announces a new activity politely, but not a ticking detail nor the page's first set", async () => {
    const user = userEvent.setup();
    const { container } = render(KtgStatus);
    const live = container.querySelector(".ta-island-live")!;
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.textContent).toBe("");
    await user.click(screen.getByRole("button", { name: "Tick" }));
    expect(live.textContent).toBe("");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(live.textContent).toBe("Syncing roles");
  });

  it("shows the queue position and steps through it with Next", async () => {
    const user = userEvent.setup();
    render(DynamicIsland, { props: { activities: [{ id: "a", label: "Deploying" }, { id: "b", label: "Syncing" }], expanded: true } });
    expect(screen.getByText("1 of 2")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next activity" }));
    expect(screen.getByText("2 of 2")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Syncing/, expanded: true })).toBeTruthy();
  });

  it("cycles several activities at the full level only, and never while expanded", async () => {
    fakeClock();
    document.documentElement.dataset.tallaoMotion = "full";
    const activities = [{ id: "a", label: "Deploying" }, { id: "b", label: "Syncing" }];
    const { rerender } = render(DynamicIsland, { props: { activities, cycle: 2000 } });
    await vi.advanceTimersByTimeAsync(2100);
    expect(screen.getByRole("button", { name: /Syncing/ })).toBeTruthy();
    document.documentElement.dataset.tallaoMotion = "calm";
    await tick();
    await vi.advanceTimersByTimeAsync(5000);
    expect(screen.getByRole("button", { name: /Syncing/ })).toBeTruthy();
    document.documentElement.dataset.tallaoMotion = "full";
    await rerender({ activities, cycle: 2000, expanded: true });
    await vi.advanceTimersByTimeAsync(5000);
    expect(screen.getByRole("button", { name: /Syncing/ })).toBeTruthy();
  });

  it("renders nothing without activities", () => {
    const { container } = render(DynamicIsland, { props: { activities: [] } });
    expect(container.querySelector(".ta-island")).toBeNull();
  });

  it("has no axe violations, collapsed and expanded", async () => {
    const { container } = render(KtgStatus);
    expect(await axeViolations(container)).toEqual([]);
    await fireEvent.click(screen.getByRole("button", { name: /Deploying/ }));
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("HubDiagram", () => {
  it("lists the nodes with their status in words, as buttons when onselect is given", async () => {
    const user = userEvent.setup();
    const onselect = vi.fn();
    const { container } = render(KtgStatus, { props: { onselect } });
    const hub = screen.getByRole("group", { name: "Connections" });
    const items = within(hub).getAllByRole("listitem");
    expect(items.map((li) => li.textContent?.trim())).toEqual(["Database OK", "Gateway Check", "Queue Down"]);
    await user.click(within(hub).getByRole("button", { name: "Database OK" }));
    expect(onselect).toHaveBeenCalledWith(expect.objectContaining({ id: "db" }));
    // Each status has its own glyph, not only a colour.
    const shapes = new Set([...container.querySelectorAll(".ta-hub-glyph")].map((g) => g.innerHTML));
    expect(shapes.size).toBe(3);
    expect(container.querySelector(".ta-hub-svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("lights a node's spoke on focus and hover", async () => {
    const { container } = render(KtgStatus);
    const spoke = () => container.querySelector('line[data-node="api"]')!;
    expect(spoke().classList.contains("ta-hub-spoke--hot")).toBe(false);
    screen.getByRole("button", { name: "Gateway Check" }).focus();
    await tick();
    expect(spoke().classList.contains("ta-hub-spoke--hot")).toBe(true);
    screen.getByRole("button", { name: "Gateway Check" }).blur();
    await tick();
    expect(spoke().classList.contains("ta-hub-spoke--hot")).toBe(false);
  });

  it("sends a packet with pulse() through bind:this, and drops it after its time", async () => {
    fakeClock();
    const { container } = render(KtgStatus);
    await fireEvent.click(screen.getByRole("button", { name: "Pulse" }));
    const packet = container.querySelector(".ta-hub-packet")!;
    expect(packet.getAttribute("data-node")).toBe("db");
    expect(packet.getAttribute("data-direction")).toBe("in");
    expect(container.querySelector('line[data-node="db"]')?.classList.contains("ta-hub-spoke--hot")).toBe(true);
    await vi.advanceTimersByTimeAsync(600);
    expect(container.querySelector(".ta-hub-packet")).toBeNull();
  });

  it("sends one packet per new id of the packets prop", async () => {
    const nodes = [{ id: "db", label: "Database" }];
    const { container, rerender } = render(HubDiagram, { props: { hubLabel: "Bot", nodes, packets: [{ id: 1, node: "db" }] } });
    expect(container.querySelectorAll(".ta-hub-packet")).toHaveLength(1);
    expect(container.querySelector(".ta-hub-packet")?.getAttribute("data-direction")).toBe("out");
    await rerender({ hubLabel: "Bot", nodes, packets: [{ id: 1, node: "db" }, { id: 2, node: "db", direction: "in" }] });
    expect(container.querySelectorAll(".ta-hub-packet")).toHaveLength(2);
    // Plain text without onselect.
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("runs ambient packets only at the full motion level", async () => {
    fakeClock();
    document.documentElement.dataset.tallaoMotion = "calm";
    const nodes = [{ id: "db", label: "Database" }];
    const { container } = render(HubDiagram, { props: { hubLabel: "Bot", nodes, ambient: true, packetDuration: 500 } });
    await vi.advanceTimersByTimeAsync(3000);
    expect(container.querySelector(".ta-hub-packet")).toBeNull();
    document.documentElement.dataset.tallaoMotion = "full";
    await tick();
    await vi.advanceTimersByTimeAsync(950);
    expect(container.querySelector(".ta-hub-packet--ambient")).not.toBeNull();
  });

  it("has no axe violations", async () => {
    const { container } = render(KtgStatus);
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("DotMatrix scrub", () => {
  const data = [120, 98, 0, 143];
  const columns = ["Mon", "Tue", "Wed", "Thu"];

  it("without scrub stays a picture, as before", () => {
    const { container } = render(DotMatrix, { props: { data, label: "Messages" } });
    expect(screen.getByRole("img", { name: "Messages" }).tagName.toLowerCase()).toBe("svg");
    expect(screen.queryByRole("slider")).toBeNull();
    expect(container.querySelectorAll(".ta-dot-matrix-dot--on").length).toBeGreaterThan(0);
  });

  it("moves a column cursor with the arrow keys, Home and End, and fires onscrub", async () => {
    const user = userEvent.setup();
    const onscrub = vi.fn();
    const { container } = render(DotMatrix, { props: { data, columns, label: "Messages", scrub: true, onscrub } });
    const slider = screen.getByRole("slider", { name: "Messages" });
    expect(slider.getAttribute("aria-valuetext")).toBe("Thu: 143");
    await user.tab();
    expect(document.activeElement).toBe(slider);
    await user.keyboard("{ArrowLeft}");
    expect(onscrub).toHaveBeenLastCalledWith(2, 0);
    expect(slider.getAttribute("aria-valuenow")).toBe("3");
    expect(slider.getAttribute("aria-valuetext")).toBe("Wed: 0");
    expect(container.querySelector(".ta-dot-matrix-tip")?.textContent).toBe("Wed: 0");
    expect(container.querySelector(".ta-dot-matrix-cursor")).not.toBeNull();
    await user.keyboard("{Home}");
    expect(onscrub).toHaveBeenLastCalledWith(0, 120);
    await user.keyboard("{ArrowLeft}");
    expect(slider.getAttribute("aria-valuenow")).toBe("1");
    await user.keyboard("{End}");
    expect(onscrub).toHaveBeenLastCalledWith(3, 143);
    await user.tab();
    expect(onscrub).toHaveBeenLastCalledWith(null, null);
    expect(container.querySelector(".ta-dot-matrix-tip")).toBeNull();
  });

  it("follows the pointer, with a formatted value and the default column name", async () => {
    const onscrub = vi.fn();
    const { container } = render(DotMatrix, { props: { data, label: "Messages", scrub: true, onscrub, format: (v: number) => `${v} msgs` } });
    const slider = screen.getByRole("slider");
    slider.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 40, right: 400, bottom: 40, x: 0, y: 0, toJSON() {} }) as DOMRect;
    slider.dispatchEvent(new MouseEvent("pointermove", { clientX: 150, bubbles: true }));
    await tick();
    expect(onscrub).toHaveBeenLastCalledWith(1, 98);
    expect(container.querySelector(".ta-dot-matrix-tip")?.textContent).toBe("Column 2: 98 msgs");
    slider.dispatchEvent(new MouseEvent("pointerleave"));
    await tick();
    expect(onscrub).toHaveBeenLastCalledWith(null, null);
  });

  it("has no axe violations with scrub", async () => {
    const { container } = render(DotMatrix, { props: { data, columns, label: "Messages", scrub: true } });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("SegmentCountdown", () => {
  const until = new Date(NOW + (86400 + 2 * 3600 + 3 * 60 + 4) * 1000);

  it("shows days, hours, minutes and seconds, and a sentence that changes once a minute", async () => {
    fakeClock();
    const { container } = render(SegmentCountdown, { props: { until, now: NOW, label: "Launch", locale: "en" } });
    const timer = screen.getByRole("timer");
    expect(timer.getAttribute("aria-live")).toBeNull();
    const digits = (unit: string) =>
      [...container.querySelectorAll(`[data-unit="${unit}"] .ta-countdown-strip`)].map((s) => Number(/-(\d+)/.exec((s as HTMLElement).style.transform)?.[1] ?? 0) / 10).join("");
    expect([digits("days"), digits("hours"), digits("minutes"), digits("seconds")]).toEqual(["1", "02", "03", "04"]);
    const sentence = () => container.querySelector(".ta-countdown-sr")?.textContent;
    expect(sentence()).toBe("Launch: 1 day, 2 hours, and 4 minutes left");
    await vi.advanceTimersByTimeAsync(1010);
    expect(digits("seconds")).toBe("03");
    expect(sentence()).toBe("Launch: 1 day, 2 hours, and 4 minutes left");
    await vi.advanceTimersByTimeAsync(4000);
    expect(sentence()).toBe("Launch: 1 day, 2 hours, and 3 minutes left");
    expect(screen.getAllByText("Days")).toHaveLength(1);
  });

  it("fires onend once and says so politely", async () => {
    fakeClock();
    const onend = vi.fn();
    const { container } = render(SegmentCountdown, { props: { until: NOW + 2000, now: NOW, onend, locale: "en" } });
    expect(onend).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2100);
    expect(onend).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe("Time is up");
    expect(screen.getByRole("timer").hasAttribute("data-ended")).toBe(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect(onend).toHaveBeenCalledTimes(1);
  });

  it("ticks once per second, never in a loop, when the clock moves on every read", async () => {
    // Regression: the tick effect once read the state it wrote, so a clock that differs on each
    // read re-ran it until Svelte threw effect_update_depth_exceeded.
    let t = NOW;
    const reads = vi.spyOn(Date, "now").mockImplementation(() => (t += 7));
    render(SegmentCountdown, { props: { until, now: NOW, locale: "en" } });
    await tick();
    await tick();
    expect(reads.mock.calls.length).toBeLessThan(10);
    reads.mockRestore();
  });

  it("lets the largest unit shown carry the rest", () => {
    fakeClock();
    const { container } = render(SegmentCountdown, { props: { until, now: NOW, units: ["hours", "minutes"], locale: "en" } });
    expect(container.querySelector('[data-unit="days"]')).toBeNull();
    expect(container.querySelectorAll('[data-unit="hours"] .ta-countdown-digit')).toHaveLength(2);
    expect(container.querySelector('[data-unit="hours"]')?.textContent).toContain("Hours");
    const strips = [...container.querySelectorAll('[data-unit="hours"] .ta-countdown-strip')] as HTMLElement[];
    expect(strips.map((s) => s.style.transform)).toEqual(["translateY(-20%)", "translateY(-60%)"]);
  });

  it("has no axe violations", async () => {
    const { container } = render(SegmentCountdown, { props: { until, now: NOW, locale: "en" } });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("WorldClock", () => {
  const zones = [
    { timeZone: "Europe/Madrid", label: "Madrid" },
    { timeZone: "Asia/Tokyo", label: "Tokyo" },
    { timeZone: "Not/AZone", label: "Nowhere" },
  ];

  it("shows each zone's time, day or night in words, and the offset from the viewer", async () => {
    fakeClock();
    const { container } = render(WorldClock, { props: { zones, now: NOW, locale: "en-GB", hour12: false, analog: true } });
    const list = screen.getByRole("list", { name: "World clock" });
    const [madrid, tokyo, nowhere] = within(list).getAllByRole("listitem");
    expect(madrid.querySelector("time")?.textContent).toBe("13:00");
    expect(madrid.textContent).toContain("Day");
    expect(tokyo.querySelector("time")?.textContent).toBe("21:00");
    expect(tokyo.textContent).toContain("Night");
    expect(nowhere.textContent).toContain("—");
    // Offset from the viewer's own zone, whatever the machine running the test uses.
    const diff = (540 + new Date(NOW).getTimezoneOffset()) / 60;
    const expected = diff === 0 ? "Your time" : `${Math.abs(diff)} h ${diff > 0 ? "ahead" : "behind"}`;
    expect(tokyo.querySelector(".ta-world-clock-offset")?.textContent).toBe(expected);
    expect(container.querySelectorAll(".ta-world-clock-face")).toHaveLength(2);
    expect(container.querySelector(".ta-world-clock-face")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("moves on with the minute", async () => {
    fakeClock(NOW + 30_000);
    const { container } = render(WorldClock, { props: { zones: [zones[1]], now: NOW, locale: "en-GB", hour12: false } });
    expect(container.querySelector("time")?.textContent).toBe("21:00");
    await vi.advanceTimersByTimeAsync(31_000);
    expect(container.querySelector("time")?.textContent).toBe("21:01");
  });

  it("has no axe violations", async () => {
    const { container } = render(WorldClock, { props: { zones, now: NOW, locale: "en", analog: true, layout: "list" } });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("status-diagrams family in Spanish", () => {
  it("reads every text from the labels", async () => {
    fakeClock();
    const { container } = render(KtgStatusEs);
    expect(screen.getByRole("group", { name: "Actividad en curso" })).toBeTruthy();
    expect(screen.getByText("1 de 2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Siguiente actividad" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Conexiones" }).textContent).toContain("Caído");
    expect(container.querySelector(".ta-countdown")?.textContent).toContain("Días");
    expect(container.querySelector(".ta-countdown-sr")?.textContent).toMatch(/^Quedan 1 día/);
    expect(screen.getByRole("list", { name: "Reloj mundial" }).textContent).toContain("Noche");
    expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("Columna 2: 5");
    vi.useRealTimers();
    expect(await axeViolations(container)).toEqual([]);
  });
});
