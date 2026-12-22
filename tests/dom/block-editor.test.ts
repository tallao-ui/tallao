import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { tick } from "svelte";

import type { EditorDoc } from "$lib/editor";
import { axeViolations } from "../axe";
import Editor from "../fixtures/Editor.svelte";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// jsdom lays nothing out: ProseMirror measures ranges to scroll and to place the menus.
const rect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} }) as DOMRect;
Range.prototype.getBoundingClientRect ??= rect;
Range.prototype.getClientRects ??= () =>
  ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;

async function ready(container: HTMLElement) {
  for (let i = 0; i < 100 && !container.querySelector(".ProseMirror"); i++) await wait(20);
  const pm = container.querySelector<HTMLElement>(".ProseMirror");
  expect(pm).toBeTruthy();
  return pm!;
}

/** Types into the editor's DOM the way the browser does, and lets ProseMirror read the change. */
async function typeText(text: string) {
  for (const ch of text) {
    const sel = getSelection()!;
    let node = sel.focusNode!;
    let offset = sel.focusOffset;
    if (node.nodeType !== Node.TEXT_NODE) {
      const t = document.createTextNode("");
      const ref = node.childNodes[offset] ?? null;
      if (ref && (ref as HTMLElement).tagName === "BR") node.replaceChild(t, ref);
      else node.insertBefore(t, ref);
      node = t;
      offset = 0;
    }
    const t = node as Text;
    t.insertData(offset, ch);
    sel.collapse(t, offset + 1);
    document.dispatchEvent(new Event("selectionchange"));
    await wait(0);
  }
  await wait(30);
  await tick();
}

const json = () => JSON.parse(screen.getByTestId("json").textContent!);
const caretIn = (el: Node, offset = 0) => getSelection()!.collapse(el, offset);

const article: EditorDoc = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Patch notes" }] },
    { type: "card", attrs: { kind: "tier-list", data: { id: "meta" }, id: "c1" } },
    { type: "bracket", attrs: { event: "cup" }, content: [{ type: "text", text: "kept" }] },
    { type: "paragraph", content: [{ type: "text", text: "Last" }] },
  ],
};

describe("BlockEditor", () => {
  it("is a named multi-line textbox, server HTML first, and submits JSON in a form", async () => {
    const { container } = render(Editor, { value: structuredClone(article) });
    // Before the editor loads the value is plain HTML.
    expect(container.querySelector(".ta-editor-static")?.textContent).toContain("Patch notes");
    const pm = await ready(container);
    expect(container.querySelector(".ta-editor-static")).toBeNull();
    const box = screen.getByRole("textbox", { name: "Rich text editor" });
    expect(box).toBe(pm);
    expect(box.getAttribute("aria-multiline")).toBe("true");
    const hidden = container.querySelector<HTMLInputElement>('input[type=hidden][name="body"]')!;
    expect(JSON.parse(hidden.value)).toEqual(article);
  });

  it("draws known cards with the page's snippet and keeps a block it does not know, unchanged", async () => {
    const { container } = render(Editor, { value: structuredClone(article) });
    await ready(container);
    expect(within(screen.getByTestId("card-tier-list")).getByText("Picked meta")).toBeTruthy();
    const unknown = container.querySelector(".ta-editor-card--unknown")!;
    expect(unknown.textContent).toContain("bracket");
    expect(unknown.textContent).toContain("no view for this card");
    // A card edits its own data through update(); the kept block comes out as it came in.
    await userEvent.click(screen.getByRole("button", { name: "Pick meta" }));
    expect(json()).toEqual(article);
  });

  it("gives a card the page's contexts, though ProseMirror mounts it outside the tree", async () => {
    const { container } = render(Editor, { value: structuredClone(article) });
    await ready(container);
    expect(screen.getByTestId("card-context").textContent).toBe("the page's context");
  });

  it("turns Markdown shortcuts into blocks as you type", async () => {
    const { container } = render(Editor);
    const pm = await ready(container);
    pm.focus();
    caretIn(pm.querySelector("p")!);
    await typeText("## Title");
    expect(pm.querySelector("h2")?.textContent).toBe("Title");
    expect(json().content[0]).toEqual({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] });
  });

  it("turns **text** into bold and - into a list", async () => {
    const { container } = render(Editor);
    const pm = await ready(container);
    pm.focus();
    caretIn(pm.querySelector("p")!);
    await typeText("- go **now**");
    expect(pm.querySelector("ul li strong")?.textContent).toBe("now");
  });

  it("opens the insert menu on /, filters it, moves with the arrows and inserts a card", async () => {
    const { container } = render(Editor);
    const pm = await ready(container);
    pm.focus();
    caretIn(pm.querySelector("p")!);
    await typeText("/");
    const list = screen.getByRole("listbox", { name: "Insert" });
    expect(pm.getAttribute("aria-controls")).toBe(list.id);
    const options = within(list).getAllByRole("option");
    expect(options.map((o) => o.textContent?.trim())).toEqual(
      expect.arrayContaining([expect.stringContaining("Heading"), expect.stringContaining("Tier list")]),
    );
    // A card with `menu: false` is drawn when it is in the value, but never offered.
    expect(options.some((o) => o.textContent?.includes("Template hint"))).toBe(false);
    expect(pm.getAttribute("aria-activedescendant")).toBe(options[0].id);
    await fireEvent.keyDown(pm, { key: "ArrowDown" });
    expect(pm.getAttribute("aria-activedescendant")).toBe(options[1].id);
    expect(options[1].getAttribute("aria-selected")).toBe("true");

    // The search reads the label, the kind and the keywords.
    await typeText("ranking");
    const filtered = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].textContent).toContain("Tier list");
    await fireEvent.keyDown(pm, { key: "Enter" });
    await tick();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByTestId("card-tier-list")).toBeTruthy();
    const { content } = json();
    expect(content[0].type).toBe("card");
    expect(content[0].attrs.kind).toBe("tier-list");
    expect(content[0].attrs.id).toMatch(/\S/);
    // The "/ranking" typed is gone, and a paragraph follows the card.
    expect(JSON.stringify(content)).not.toContain("ranking");
    expect(content.at(-1).type).toBe("paragraph");
    // A new empty card takes the focus, so its picker can be used at once.
    expect(document.activeElement?.textContent).toBe("Pick meta");
  });

  it("closes the insert menu with Escape and keeps what was typed; no match says so", async () => {
    const { container } = render(Editor);
    const pm = await ready(container);
    pm.focus();
    caretIn(pm.querySelector("p")!);
    await typeText("/zzz");
    expect(container.querySelector(".ta-editor-menu [role=status]")?.textContent).toBe("No results");
    await fireEvent.keyDown(pm, { key: "Escape" });
    await tick();
    expect(container.querySelector(".ta-editor-menu")).toBeNull();
    expect(pm.getAttribute("aria-controls")).toBeNull();
    expect(pm.textContent).toBe("/zzz");
  });

  it("moves a block with Alt+Shift+arrows", async () => {
    const { container } = render(Editor, { value: structuredClone(article) });
    const pm = await ready(container);
    pm.focus();
    caretIn(pm.querySelectorAll(":scope > p")[1].firstChild!, 2);
    document.dispatchEvent(new Event("selectionchange"));
    await wait(20);
    await fireEvent.keyDown(pm, { key: "ArrowUp", altKey: true, shiftKey: true });
    await tick();
    const types = json().content.map((n: { type: string }) => n.type);
    expect(types).toEqual(["paragraph", "card", "paragraph", "bracket"]);
  });

  it("inserts a card from the page through insertCard()", async () => {
    const { container } = render(Editor);
    await ready(container);
    await userEvent.click(screen.getByRole("button", { name: "Add clip" }));
    expect(json().content[0]).toMatchObject({ type: "card", attrs: { kind: "clip", data: { id: "x" } } });
    expect(screen.getByTestId("card-clip")).toBeTruthy();
  });

  it("reveal() selects a card whole and gives back its id", async () => {
    const { container } = render(Editor, { value: structuredClone(article), revealAt: 1 });
    const pm = await ready(container);
    await userEvent.click(screen.getByRole("button", { name: "Reveal" }));
    expect(screen.getByTestId("revealed").textContent).toBe("c1");
    expect(container.querySelector(".ta-editor-card--selected")).toBeTruthy();
    expect(document.activeElement).toBe(pm);
  });

  it("reveal() puts the cursor at the start of a text block, and says when there is none", async () => {
    const first = render(Editor, { value: structuredClone(article), revealAt: 3 });
    await ready(first.container);
    await userEvent.click(within(first.container).getByRole("button", { name: "Reveal" }));
    expect(within(first.container).getByTestId("revealed").textContent).toBe("null");
    expect(getSelection()!.focusNode?.textContent).toBe("Last");
    first.unmount();

    const none = render(Editor, { value: structuredClone(article), revealAt: 9 });
    await ready(none.container);
    await userEvent.click(within(none.container).getByRole("button", { name: "Reveal" }));
    expect(within(none.container).getByTestId("revealed").textContent).toBe("undefined");
  });

  it("is not editable when read-only, and the cards know it", async () => {
    const { container } = render(Editor, { value: structuredClone(article), readonly: true });
    const pm = await ready(container);
    expect(pm.getAttribute("contenteditable")).toBe("false");
    expect(screen.getByRole("button", { name: "Pick meta" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("removes a card with its Remove button", async () => {
    const { container } = render(Editor, { value: structuredClone(article) });
    await ready(container);
    await userEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    const types = json().content.map((n: { type: string }) => n.type);
    expect(types).toEqual(["paragraph", "bracket", "paragraph"]);
  });

  it("finds no axe violations, with the insert menu open", async () => {
    const { container } = render(Editor, { value: structuredClone(article) });
    const pm = await ready(container);
    pm.focus();
    caretIn(pm.querySelectorAll(":scope > p")[1].firstChild!, 4);
    await typeText(" /");
    expect(screen.getByRole("listbox")).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });
});

import { Command } from "$lib/components";

describe("Mod+K between the editor and a command palette", () => {
  it("asks for a link with text selected; the palette leaves a key that was already used", async () => {
    const { container } = render(Editor, { value: structuredClone(article) });
    const pm = await ready(container);
    pm.focus();
    const text = pm.querySelector("p")!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 5);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    await wait(30);
    expect(screen.getByRole("toolbar", { name: "Formatting" })).toBeTruthy();
    await fireEvent.keyDown(pm, { key: "k", ctrlKey: true });
    await tick();
    await wait(10);
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Link" }));
  });

  it("Command does not open on a Ctrl+K another field already handled", async () => {
    render(Command, { items: [] });
    const used = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true });
    used.preventDefault();
    window.dispatchEvent(used);
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true }));
    await tick();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("BlockEditor keeps what it does not know, at any depth", () => {
  const foreign: EditorDoc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Pull " },
          { type: "text", text: "Ruan", marks: [{ type: "highlight", attrs: { color: "gold" } }, { type: "strong" }] },
          { type: "text", text: " with " },
          { type: "mention", attrs: { id: "u1", label: "@Vex" } },
          { type: "text", text: " and " },
          { type: "text", text: "this", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
        ],
      },
      { type: "blockquote", content: [{ type: "callout", attrs: { tone: "tip" }, content: [{ type: "text", text: "Tip" }] }] },
      { type: "bullet_list", content: [{ type: "list_item", content: [{ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Odd" }] }] }] },
      { type: "code_block", content: [{ type: "text", text: "x", marks: [{ type: "strong" }] }] },
      { type: "paragraph", content: [{ type: "text", text: "End" }] },
    ],
  };

  it("gives every unknown mark, inline element and block back unchanged, also after an edit elsewhere", async () => {
    const { container } = render(Editor, { value: structuredClone(foreign) });
    const pm = await ready(container);
    // The unknown pieces show: the mention as its label, locked; the highlight underlined.
    const inlineKept = pm.querySelector(".ta-editor-kept-inline")!;
    expect(inlineKept.textContent).toBe("@Vex");
    expect(inlineKept.getAttribute("contenteditable")).toBe("false");
    expect(pm.querySelectorAll(".ta-editor-kept-mark")).toHaveLength(2);
    expect(pm.querySelector(".ta-editor-kept-mark strong, strong .ta-editor-kept-mark")?.textContent).toBe("Ruan");
    // The quote holds the unknown block as a kept card; the odd list and the marked code are kept whole.
    expect(container.querySelectorAll(".ta-editor-card--unknown")).toHaveLength(3);

    // Typing in another paragraph rebuilds the value from the editor, and leaves them alone.
    pm.focus();
    const end = [...pm.querySelectorAll(":scope > p")].at(-1)!;
    caretIn(end.firstChild!, 3);
    await typeText("!");
    const value = json();
    expect(value.content.at(-1)).toEqual({ type: "paragraph", content: [{ type: "text", text: "End!" }] });
    expect(value.content.slice(0, -1)).toEqual(foreign.content.slice(0, -1));
  });
});
