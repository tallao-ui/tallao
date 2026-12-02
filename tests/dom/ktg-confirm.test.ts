import fs from "node:fs";

import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { tick } from "svelte";

import { axeViolations } from "../axe";
import KtgConfirm from "../fixtures/KtgConfirm.svelte";

const log = () => screen.getByTestId("log").textContent;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// jsdom has no PointerEvent: a MouseEvent of that type carries the button and clientX.
const ptr = (type: string, init: MouseEventInit & { pointerId?: number }) =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }), { pointerId: init.pointerId ?? 1 });

afterEach(() => {
  vi.useRealTimers();
  delete document.documentElement.dataset.tallaoMotion;
});

describe("HoldToConfirm", () => {
  it("is a button described by the hold hint", () => {
    render(KtgConfirm);
    const button = screen.getByRole("button", { name: /Delete server/ });
    expect(button.getAttribute("type")).toBe("button");
    const hint = document.getElementById(button.getAttribute("aria-describedby")!);
    expect(hint?.textContent).toBe("Press and hold to confirm");
  });

  it("fires onconfirm only after Space is held for the whole duration", async () => {
    vi.useFakeTimers();
    render(KtgConfirm);
    const button = screen.getByRole("button", { name: /Delete server/ });
    await fireEvent.keyDown(button, { key: " " });
    vi.advanceTimersByTime(1000);
    // A key repeat does not restart the hold.
    await fireEvent.keyDown(button, { key: " ", repeat: true });
    vi.advanceTimersByTime(499);
    expect(log()).toBe("");
    vi.advanceTimersByTime(2);
    await tick();
    expect(log()).toBe("held");
    await fireEvent.keyUp(button, { key: " " });
  });

  it("released early, nothing happens; a plain click does nothing either", async () => {
    vi.useFakeTimers();
    render(KtgConfirm);
    const button = screen.getByRole("button", { name: /Delete server/ });
    await fireEvent.keyDown(button, { key: "Enter" });
    vi.advanceTimersByTime(800);
    await fireEvent.keyUp(button, { key: "Enter" });
    vi.advanceTimersByTime(3000);
    await fireEvent.click(button);
    await tick();
    expect(log()).toBe("");
  });

  it("works by pointer, and under reduced motion the hold still confirms", async () => {
    document.documentElement.dataset.tallaoMotion = "reduce";
    vi.useFakeTimers();
    render(KtgConfirm, { holdDuration: 400 });
    const button = screen.getByRole("button", { name: /Delete server/ });
    await fireEvent(button, ptr("pointerdown", { button: 0, pointerId: 1 }));
    vi.advanceTimersByTime(450);
    await tick();
    expect(log()).toBe("held");
  });

  it("has a reduced-motion rule and a coarse-pointer rule", () => {
    const src = fs.readFileSync("src/lib/components/hold-to-confirm.svelte", "utf8");
    expect(src).toContain("prefers-reduced-motion");
    expect(src).toMatch(/pointer: coarse[\s\S]*2\.75rem/);
  });
});

describe("SlideToConfirm", () => {
  it("is an APG slider: arrows step, reaching the end completes it, Home resets", async () => {
    render(KtgConfirm);
    const slider = screen.getByRole("slider", { name: "Slide to publish" });
    expect(slider.getAttribute("aria-valuenow")).toBe("0");
    slider.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(slider.getAttribute("aria-valuenow")).toBe("25");
    await userEvent.keyboard("{ArrowLeft}");
    expect(slider.getAttribute("aria-valuenow")).toBe("0");
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(log()).toBe("");
    await userEvent.keyboard("{ArrowRight}");
    expect(log()).toBe("slid");
    expect(slider.getAttribute("aria-valuenow")).toBe("100");
    expect(slider.getAttribute("aria-valuetext")).toBe("Confirmed");
    await userEvent.keyboard("{Home}");
    expect(slider.getAttribute("aria-valuenow")).toBe("0");
    await userEvent.keyboard("{End}");
    expect(log()).toBe("slid,slid");
  });

  it("completes by itself when dragged past the threshold, and springs back short of it", async () => {
    render(KtgConfirm);
    const slider = screen.getByRole("slider", { name: "Slide to publish" });
    const track = slider.parentElement!;
    track.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 48, right: 240, bottom: 48, x: 0, y: 0, toJSON() {} });
    slider.getBoundingClientRect = () => ({ left: 0, top: 0, width: 40, height: 40, right: 40, bottom: 40, x: 0, y: 0, toJSON() {} });
    await fireEvent(slider, ptr("pointerdown", { button: 0, clientX: 20, pointerId: 1 }));
    await fireEvent(slider, ptr("pointermove", { clientX: 120, pointerId: 1 }));
    expect(slider.getAttribute("aria-valuenow")).toBe("50");
    await fireEvent(slider, ptr("pointerup", { clientX: 120, pointerId: 1 }));
    expect(slider.getAttribute("aria-valuenow")).toBe("0");
    expect(log()).toBe("");
    await fireEvent(slider, ptr("pointerdown", { button: 0, clientX: 20, pointerId: 1 }));
    await fireEvent(slider, ptr("pointermove", { clientX: 210, pointerId: 1 }));
    expect(log()).toBe("slid");
    expect(slider.getAttribute("aria-valuenow")).toBe("100");
  });

  it("resetAfter puts it back at the start", async () => {
    render(KtgConfirm, { resetAfter: 50 });
    const slider = screen.getByRole("slider", { name: "Slide to publish" });
    slider.focus();
    await userEvent.keyboard("{End}");
    expect(slider.getAttribute("aria-valuenow")).toBe("100");
    await wait(80);
    expect(slider.getAttribute("aria-valuenow")).toBe("0");
  });

  it("disabled: out of the tab order and deaf to keys", async () => {
    render(KtgConfirm);
    const slider = screen.getByRole("slider", { name: "Slide off" });
    expect(slider.getAttribute("aria-disabled")).toBe("true");
    expect(slider.getAttribute("tabindex")).toBe("-1");
    await fireEvent.keyDown(slider, { key: "End" });
    expect(slider.getAttribute("aria-valuenow")).toBe("0");
  });
});

describe("InlineConfirm", () => {
  it("turns into the question in place with focus on Cancel; Escape reverts", async () => {
    render(KtgConfirm);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    const group = screen.getByRole("group", { name: "Are you sure?" });
    expect(document.activeElement).toBe(within(group).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Are you sure?" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove" }));
    expect(log()).toBe("inline-no");
  });

  it("Confirm fires onconfirm and puts the button back", async () => {
    render(KtgConfirm);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(log()).toBe("inline-yes");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove" }));
  });

  it("focus leaving the question cancels it", async () => {
    render(KtgConfirm);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await userEvent.click(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("group")).toBeNull();
    expect(log()).toBe("inline-no");
  });
});

describe("RadialMenu", () => {
  it("opens a menu of labelled items, arrows go round the circle, Escape returns focus", async () => {
    render(KtgConfirm);
    const trigger = screen.getByRole("button", { name: "Quick actions" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByRole("menu", { name: "Quick actions" });
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((i) => i.textContent?.trim())).toEqual(["New", "Duplicate", "Archive"]);
    expect(document.activeElement).toBe(items[0]);
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(items[1]);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(items[0]);
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(items[2]);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("places the items on the arc and runs the chosen one", async () => {
    render(KtgConfirm);
    const trigger = screen.getByRole("button", { name: "Quick actions" });
    trigger.focus();
    await userEvent.keyboard("{ArrowUp}");
    const items = screen.getAllByRole("menuitem");
    expect(document.activeElement).toBe(items[2]);
    // Default arc: from the left (-180°) over the top to the right (0°), 88 px out.
    expect(items[0].style.getPropertyValue("--ta-radial-x")).toBe("-88px");
    expect(items[1].style.getPropertyValue("--ta-radial-y")).toBe("-88px");
    expect(items[2].style.getPropertyValue("--ta-radial-x")).toBe("88px");
    await userEvent.keyboard("{Enter}");
    expect(log()).toBe("archive");
    expect(document.activeElement).toBe(trigger);
  });
});

describe("HoverCard", () => {
  it("opens on focus, describes its trigger, lets Tab into it, and Escape closes it", async () => {
    render(KtgConfirm);
    const link = screen.getByRole("link", { name: "@ana" });
    link.focus();
    await tick();
    const card = screen.getByRole("group", { name: "Profile of Ana" });
    expect(link.getAttribute("aria-describedby")).toBe(card.id);
    await userEvent.tab();
    expect(document.activeElement).toBe(within(card).getByRole("link", { name: "Profile" }));
    await wait(150);
    expect(screen.queryByRole("group", { name: "Profile of Ana" })).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Profile of Ana" })).toBeNull();
  });

  it("opens on hover after the delay and stays while the pointer is over the card", async () => {
    render(KtgConfirm);
    const link = screen.getByRole("link", { name: "@ana" });
    await fireEvent.pointerEnter(link, { pointerType: "mouse" });
    await wait(100);
    expect(screen.queryByRole("group", { name: "Profile of Ana" })).toBeNull();
    await wait(300);
    const card = screen.getByRole("group", { name: "Profile of Ana" });
    await fireEvent.pointerLeave(link);
    await fireEvent.pointerEnter(card);
    await wait(200);
    expect(screen.queryByRole("group", { name: "Profile of Ana" })).not.toBeNull();
    await fireEvent.pointerLeave(card);
    await wait(200);
    expect(screen.queryByRole("group", { name: "Profile of Ana" })).toBeNull();
  });
});

describe("AvatarGroup", () => {
  it("is a list of faces with a +N chip that reads the full count", () => {
    render(KtgConfirm);
    const list = screen.getByRole("list", { name: "12 people" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(within(list).getByRole("img", { name: "Ana Ruiz" })).toBeTruthy();
    expect(within(list).queryByRole("img", { name: "Dan Eko" })).toBeNull();
    const more = within(list).getByRole("img", { name: "9 more, 12 in total" });
    expect(more.textContent).toBe("+9");
  });

  it("with tooltip, each name shows on keyboard focus", async () => {
    render(KtgConfirm);
    const list = screen.getByRole("list", { name: "Reviewers" });
    const face = within(list).getByRole("img", { name: "Eve Fox" }).parentElement!;
    expect(face.getAttribute("tabindex")).toBe("0");
    const tip = document.getElementById(face.getAttribute("aria-describedby")!)!;
    expect(tip.getAttribute("role")).toBe("tooltip");
    expect(tip.textContent?.trim()).toBe("Eve Fox");
  });
});

describe("the confirm-menus family", () => {
  it("has no axe violations, closed and open", async () => {
    const { container } = render(KtgConfirm);
    expect(await axeViolations(container)).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await userEvent.click(screen.getByRole("button", { name: "Quick actions" }));
    expect(await axeViolations(document.body)).toEqual([]);
  });

  it("speaks Spanish with setLabels(es)", async () => {
    render(KtgConfirm, { spanish: true });
    const button = screen.getByRole("button", { name: /Delete server/ });
    expect(document.getElementById(button.getAttribute("aria-describedby")!)?.textContent).toBe("Mantén pulsado para confirmar");
    expect(screen.getByRole("list", { name: "12 personas" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "9 más, 12 en total" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByRole("group", { name: "¿Seguro?" })).toBeTruthy();
    const slider = screen.getByRole("slider", { name: "Slide to publish" });
    slider.focus();
    await userEvent.keyboard("{End}");
    expect(slider.getAttribute("aria-valuetext")).toBe("Confirmado");
  });
});
