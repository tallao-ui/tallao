/**
 * The "inputs" family: ColorPicker (APG sliders, hex field, swatches, form value, popover),
 * EmojiPicker (search, APG tabs, APG grid with a roving tabindex, recent), TemplateTextarea
 * (combobox-style variable list) and PasswordStrength (meter with a text verdict and hints).
 */
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { tick } from "svelte";

import { estimatePassword } from "$lib/components";
import { findTrigger } from "$lib/internal/trigger";

import { axeViolations } from "../axe";
import KtgInputs from "../fixtures/KtgInputs.svelte";
import TemplateHandlers from "../fixtures/TemplateHandlers.svelte";

const formValue = (name: string) => new FormData(screen.getByTestId("form") as HTMLFormElement).get(name);

describe("ColorPicker", () => {
  it("is a group named by its Field, with APG sliders that carry their values as text", () => {
    render(KtgInputs);
    const group = screen.getByRole("group", { name: "Accent" });
    const area = within(group).getByRole("slider", { name: "Saturation and brightness" });
    expect(area.getAttribute("aria-valuetext")).toBe("Saturation 100%, brightness 100%");
    const hue = within(group).getByRole("slider", { name: "Hue" });
    expect(hue.getAttribute("aria-valuenow")).toBe("0");
    expect(hue.getAttribute("aria-valuetext")).toBe("0°");
    expect(within(group).getByRole("slider", { name: "Opacity" }).getAttribute("aria-valuetext")).toBe("100%");
    expect((within(group).getByRole("textbox", { name: "Hex code" }) as HTMLInputElement).value).toBe("#ff0000");
    expect(formValue("accent")).toBe("#ff0000");
  });

  it("moves with the keyboard: arrows, Shift for 10, Home/End, PageUp/PageDown", async () => {
    render(KtgInputs);
    const group = screen.getByRole("group", { name: "Accent" });
    const area = within(group).getByRole("slider", { name: "Saturation and brightness" });
    area.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(area.getAttribute("aria-valuetext")).toBe("Saturation 100%, brightness 99%");
    await userEvent.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    expect(area.getAttribute("aria-valuenow")).toBe("90");
    await userEvent.keyboard("{PageDown}");
    expect(area.getAttribute("aria-valuetext")).toBe("Saturation 90%, brightness 89%");
    await userEvent.keyboard("{Home}");
    expect(area.getAttribute("aria-valuenow")).toBe("0");
    await userEvent.keyboard("{End}");
    expect(area.getAttribute("aria-valuenow")).toBe("100");

    const hue = within(group).getByRole("slider", { name: "Hue" });
    hue.focus();
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}{ArrowUp}");
    expect(hue.getAttribute("aria-valuenow")).toBe("11");
    await userEvent.keyboard("{End}");
    expect(hue.getAttribute("aria-valuenow")).toBe("360");
    await userEvent.keyboard("{Home}");
    expect(hue.getAttribute("aria-valuenow")).toBe("0");

    const alpha = within(group).getByRole("slider", { name: "Opacity" });
    alpha.focus();
    await userEvent.keyboard("{PageDown}");
    expect(alpha.getAttribute("aria-valuetext")).toBe("90%");
    // An 8-digit hex once it is not opaque.
    expect(screen.getByTestId("color").textContent).toMatch(/^#[0-9a-f]{6}e6$/);
  });

  it("the hex field applies a valid value, marks an invalid one and restores it on blur", async () => {
    render(KtgInputs);
    const hex = screen.getByRole("textbox", { name: "Hex code" }) as HTMLInputElement;
    await userEvent.clear(hex);
    await userEvent.type(hex, "#00f");
    expect(screen.getByTestId("color").textContent).toBe("#0000ff");
    expect(formValue("accent")).toBe("#0000ff");
    expect(screen.getAllByRole("slider", { name: "Hue" })[0].getAttribute("aria-valuenow")).toBe("240");
    await userEvent.type(hex, "zz");
    expect(hex.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByTestId("color").textContent).toBe("#0000ff");
    await userEvent.tab();
    expect(hex.value).toBe("#0000ff");
    expect(hex.hasAttribute("aria-invalid")).toBe(false);
  });

  it("swatches are toggle buttons; a value from outside moves the controls", async () => {
    render(KtgInputs);
    const swatches = screen.getByRole("group", { name: "Preset colors" });
    const blue = within(swatches).getByRole("button", { name: "Blue" });
    expect(blue.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(blue);
    expect(blue.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("color").textContent).toBe("#0000ff");
    await userEvent.click(within(swatches).getByRole("button", { name: "#00ff00" }));
    expect(screen.getByTestId("color").textContent).toBe("#00ff00");

    await userEvent.click(screen.getByTestId("set-color"));
    await tick();
    const area = screen.getAllByRole("slider", { name: "Saturation and brightness" })[0];
    // Grey: no saturation, and the hue the person had (green) stays.
    expect(area.getAttribute("aria-valuenow")).toBe("0");
    expect(screen.getAllByRole("slider", { name: "Hue" })[0].getAttribute("aria-valuenow")).toBe("120");
    expect((screen.getByRole("textbox", { name: "Hex code" }) as HTMLInputElement).value).toBe("#808080");
  });

  it("the pointer drags the area", async () => {
    render(KtgInputs);
    const area = screen.getAllByRole("slider", { name: "Saturation and brightness" })[0];
    area.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} });
    // jsdom has no PointerEvent: a MouseEvent with the pointer type carries the coordinates.
    const pointer = (type: string, clientX: number, clientY: number) =>
      area.dispatchEvent(new MouseEvent(type, { clientX, clientY, button: 0, bubbles: true }));
    pointer("pointerdown", 100, 25);
    await tick();
    expect(area.getAttribute("aria-valuetext")).toBe("Saturation 50%, brightness 75%");
    pointer("pointermove", 200, 100);
    await tick();
    expect(area.getAttribute("aria-valuetext")).toBe("Saturation 100%, brightness 0%");
    pointer("pointerup", 200, 100);
    pointer("pointermove", 0, 0);
    await tick();
    expect(area.getAttribute("aria-valuenow")).toBe("100");
  });

  it("inline={false}: a trigger names the colour and opens the panel in a popover", async () => {
    render(KtgInputs);
    const trigger = screen.getByRole("button", { name: "Embed color #22d3ee" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Embed color" });
    expect(within(dialog).getByRole("slider", { name: "Hue" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Embed color" })).toBeNull();
  });
});

describe("EmojiPicker", () => {
  it("has tabs, a grid of named buttons and one Tab stop in the grid", () => {
    render(KtgInputs);
    const picker = screen.getByRole("group", { name: "Emoji picker" });
    const tabs = within(picker).getAllByRole("tab");
    expect(tabs[0].getAttribute("aria-label")).toBe("Custom");
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(within(picker).getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(tabs[0].id);
    const smileys = within(picker).getByRole("tab", { name: "Smileys and emotion" });
    expect(smileys.getAttribute("tabindex")).toBe("-1");
    expect(within(picker).getByRole("grid", { name: "Custom" })).toBeTruthy();
  });

  it("tabs move with the arrows; the grid moves with arrows, Home/End and picks with Enter", async () => {
    const onselect = vi.fn();
    render(KtgInputs, { onselect });
    const picker = screen.getByRole("group", { name: "Emoji picker" });
    within(picker).getAllByRole("tab")[0].focus();
    await userEvent.keyboard("{ArrowRight}");
    const smileys = within(picker).getByRole("tab", { name: "Smileys and emotion" });
    expect(document.activeElement).toBe(smileys);
    expect(smileys.getAttribute("aria-selected")).toBe("true");
    const grid = within(picker).getByRole("grid", { name: "Smileys and emotion" });
    const cells = within(grid).getAllByRole("button");
    expect(cells.filter((c) => c.getAttribute("tabindex") === "0")).toHaveLength(1);
    cells[0].focus();
    await userEvent.keyboard("{ArrowRight}{ArrowDown}");
    // 4 columns: right to 1, down to 5.
    expect(document.activeElement).toBe(cells[5]);
    expect(cells[5].getAttribute("tabindex")).toBe("0");
    await userEvent.keyboard("{End}");
    expect(document.activeElement).toBe(cells[7]);
    await userEvent.keyboard("{Home}");
    expect(document.activeElement).toBe(cells[4]);
    await userEvent.keyboard("{Control>}{End}{/Control}");
    expect(document.activeElement).toBe(cells.at(-1));
    await userEvent.keyboard("{Control>}{Home}{/Control}{ArrowUp}{ArrowLeft}");
    expect(document.activeElement).toBe(cells[0]);
    await userEvent.keyboard("{Enter}");
    expect(onselect).toHaveBeenCalledWith({ id: "😀", char: "😀", name: "grinning face" });
    // Recently used comes first now.
    expect(screen.getByTestId("recent").textContent).toBe("😀");
    expect(within(picker).getAllByRole("tab")[0].getAttribute("aria-label")).toBe("Recently used");
  });

  it("search matches every word, counts the results, finds custom emoji and Enter picks the first", async () => {
    const onselect = vi.fn();
    render(KtgInputs, { onselect });
    const picker = screen.getByRole("group", { name: "Emoji picker" });
    const search = within(picker).getByRole("searchbox", { name: "Search emoji" });
    await userEvent.type(search, "thumbs");
    const grid = within(picker).getByRole("grid", { name: "Search results" });
    expect(within(grid).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["thumbs up", "thumbs down"]);
    expect(within(picker).getByRole("status").textContent).toBe("2 results");
    expect(within(picker).queryByRole("tabpanel")).toBeNull();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("thumbs up");
    await userEvent.clear(search);
    await userEvent.type(search, "kit");
    expect(within(picker).getByRole("button", { name: "kit logo" })).toBeTruthy();
    await userEvent.keyboard("{Enter}");
    expect(onselect).toHaveBeenCalledWith({ id: "kit", name: "kit logo", url: expect.stringContaining("data:") });
    await userEvent.clear(search);
    await userEvent.type(search, "zzzz");
    expect(within(picker).getByRole("status").textContent).toBe("No emoji found");
    expect(within(picker).queryByRole("grid")).toBeNull();
  });
});

describe("TemplateTextarea", () => {
  const field = () => screen.getByRole("textbox", { name: "Welcome message" }) as HTMLTextAreaElement;

  it("opens the list on the trigger, filters, and inserts {name} with Enter", async () => {
    const oninsert = vi.fn();
    render(KtgInputs, { oninsert });
    expect(field().getAttribute("aria-autocomplete")).toBe("list");
    await userEvent.type(field(), "Hi {{");
    const list = screen.getByRole("listbox", { name: "Variables" });
    expect(within(list).getAllByRole("option")).toHaveLength(3);
    expect(field().getAttribute("aria-controls")).toBe(list.id);
    expect(within(list).getAllByRole("option")[0].textContent).toContain("e.g. Ana");
    await userEvent.type(field(), "u");
    // "u" is in user and count; user starts with it.
    expect(within(list).getAllByRole("option").map((o) => o.querySelector(".ta-template-name")?.textContent)).toEqual(["{user}", "{count}"]);
    await userEvent.keyboard("{ArrowDown}");
    const active = document.getElementById(field().getAttribute("aria-activedescendant")!)!;
    expect(active.textContent).toContain("{count}");
    expect(active.getAttribute("aria-selected")).toBe("true");
    await userEvent.keyboard("{ArrowUp}{Enter}");
    expect(screen.getByTestId("template").textContent).toBe("Hi {user}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(oninsert).toHaveBeenCalledWith("user");
    expect(field().selectionStart).toBe("Hi {user}".length);
    expect(formValue("welcome")).toBe("Hi {user}");
  });

  it("Tab inserts, Escape closes, a space ends the query, a click inserts", async () => {
    render(KtgInputs);
    await userEvent.type(field(), "{{se");
    await userEvent.keyboard("{Tab}");
    expect(screen.getByTestId("template").textContent).toBe("{server}");
    expect(document.activeElement).toBe(field());
    await userEvent.type(field(), " {{");
    expect(screen.getByRole("listbox")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    await userEvent.type(field(), "c ");
    expect(screen.queryByRole("listbox")).toBeNull();
    await userEvent.type(field(), "{{");
    await userEvent.click(screen.getByRole("option", { name: /count/ }));
    expect(screen.getByTestId("template").textContent).toBe("{server} {c {count}");
  });

  it("does not double a closing brace already after the caret", async () => {
    render(KtgInputs);
    await userEvent.type(field(), "{{}");
    field().setSelectionRange(1, 1);
    await userEvent.keyboard("co");
    await userEvent.keyboard("{Enter}");
    expect(screen.getByTestId("template").textContent).toBe("{count}");
  });

  it("calls the handlers passed to it, and an inserted variable fires input", async () => {
    const seen: string[] = [];
    const oninput = vi.fn((e: Event) => seen.push((e.currentTarget as HTMLTextAreaElement).value));
    const onkeydown = vi.fn();
    const onclick = vi.fn();
    const onblur = vi.fn();
    render(TemplateHandlers, { oninput, onkeydown, onclick, onblur });
    const box = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    await userEvent.type(box, "Hi {{u");
    expect(seen.at(-1)).toBe("Hi {u");
    expect(onclick).toHaveBeenCalled();
    await userEvent.keyboard("{Enter}");
    // The list took the Enter: the consumer still hears it, marked as handled.
    const enter = onkeydown.mock.calls.map(([e]) => e as KeyboardEvent).find((e) => e.key === "Enter")!;
    expect(enter.defaultPrevented).toBe(true);
    await tick();
    expect(box.value).toBe("Hi {user}");
    expect(seen.at(-1)).toBe("Hi {user}");
    expect(screen.queryByRole("listbox")).toBeNull();
    box.blur();
    expect(onblur).toHaveBeenCalled();
  });

  it("the trigger helper keeps PromptInput's rules and adds the anywhere-in-a-word mode", () => {
    expect(findTrigger("mail me@", ["@"])).toBeNull();
    expect(findTrigger("hi @me", ["#", "@"])).toEqual({ index: 1, start: 3, query: "me" });
    expect(findTrigger("hi @me x", ["@"])).toBeNull();
    expect(findTrigger("id:{us", ["{"], { wordStart: false, stop: /\s|\{|\}/ })).toEqual({ index: 0, start: 3, query: "us" });
    expect(findTrigger("{user} ok", ["{"], { wordStart: false, stop: /\s|\{|\}/ })).toBeNull();
  });
});

describe("PasswordStrength", () => {
  it("is a named meter with the verdict as text, and hints", () => {
    render(KtgInputs, { password: "hunter22" });
    const meter = screen.getByRole("meter", { name: "Password strength" });
    expect(meter.getAttribute("aria-valuemax")).toBe("4");
    expect(meter.getAttribute("aria-valuenow")).toBe("2");
    expect(meter.getAttribute("aria-valuetext")).toBe("Fair");
    const root = document.getElementById("strength")!;
    expect(root.textContent).toContain("Fair");
    expect(within(root).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Mix upper and lower case letters",
      "Add a symbol",
      "A longer password is stronger",
    ]);
  });

  it("says when nothing is typed, and a common or personal password scores low", async () => {
    const { rerender } = render(KtgInputs);
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("Not entered");
    expect(document.querySelectorAll("#strength li")).toHaveLength(0);
    await rerender({ password: "Password1!" });
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("Very weak");
    expect(document.querySelector("#strength li")?.textContent).toBe("This is one of the most common passwords");
    await rerender({ password: "Lopez#Garden-2026" });
    expect(screen.getByRole("meter").getAttribute("aria-valuenow")).toBe("1");
    expect(document.querySelector("#strength li")?.textContent).toBe("Avoid your name or email");
  });

  it("the estimate weighs length, classes, runs and sequences", () => {
    expect(estimatePassword("").score).toBe(0);
    expect(estimatePassword("aaaaaaaa").reasons).toContain("repeat");
    expect(estimatePassword("abcdefgh").reasons).toContain("sequence");
    expect(estimatePassword("xqwertyx").reasons).toContain("sequence");
    expect(estimatePassword("short").reasons).toContain("short");
    expect(estimatePassword("Tr0ub4dor&3").score).toBe(3);
    expect(estimatePassword("correct horse battery staple")).toEqual({ score: 4, bits: expect.any(Number), reasons: [] });
    // Under the minimum length the score is capped at 1.
    expect(estimatePassword("Zq9#vL2", { minLength: 8 }).score).toBeLessThanOrEqual(1);
  });
});

describe("the inputs family has no axe violations", () => {
  it("at rest, with the list and the popover open", async () => {
    const { container } = render(KtgInputs, { password: "hunter22" });
    expect(await axeViolations(container)).toEqual([]);
    await userEvent.type(screen.getByRole("textbox", { name: "Welcome message" }), "{{");
    await userEvent.click(screen.getByRole("button", { name: "Embed color #22d3ee" }));
    expect(await axeViolations(document.body)).toEqual([]);
  });
});
