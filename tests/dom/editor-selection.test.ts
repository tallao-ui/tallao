// The selected text for an app that rewrites it (selection.ts): read as Markdown, put back as one
// step, refused when it changed, and only for plain text.
import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";

import { docFromValue, EditorState, replaceSelectedText, schema, selectedText, TextSelection, valueFromDoc } from "$lib/editor/setup";
import type { EditorDoc } from "$lib/editor";
import Editor from "../fixtures/Editor.svelte";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} }) as DOMRect;
Range.prototype.getBoundingClientRect ??= rect;
Range.prototype.getClientRects ??= () =>
  ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;

const doc: EditorDoc = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Use the " },
        { type: "text", text: "ice team", marks: [{ type: "strong" }] },
        { type: "text", text: " and read the " },
        { type: "text", text: "guide", marks: [{ type: "link", attrs: { href: "https://example.test/guide" } }] },
        { type: "text", text: " (2*3)." },
      ],
    },
    { type: "paragraph", content: [{ type: "text", text: "Second paragraph." }] },
    { type: "card", attrs: { kind: "tier-list", data: null, id: "c1" } },
    { type: "paragraph", content: [{ type: "text", text: "After the card." }] },
  ],
};

/** A state with the text from `from` to `to` (positions in the document) selected. */
function selecting(from: number, to: number, value: EditorDoc = doc) {
  const d = docFromValue(value);
  return EditorState.create({ doc: d, schema, selection: TextSelection.create(d, from, to) });
}
const firstEnd = () => docFromValue(doc).child(0).nodeSize - 1;

describe("selectedText", () => {
  it("reads marks and links as Markdown, escaping what would read as Markdown", () => {
    const s = selectedText(selecting(1, firstEnd()))!;
    expect(s.text).toBe("Use the ice team and read the guide (2*3).");
    expect(s.markdown).toBe("Use the **ice team** and read the [guide](https://example.test/guide) (2\\*3).");
    expect(s.blocks).toBe(1);
  });

  it("joins sibling paragraphs with a blank line", () => {
    const end = firstEnd() + 2 + "Second".length;
    const s = selectedText(selecting(firstEnd() - 6, end))!;
    expect(s.markdown).toBe("(2\\*3).\n\nSecond");
    expect(s.blocks).toBe(2);
  });

  it("is null when nothing is selected or a card is in it", () => {
    expect(selectedText(selecting(3, 3))).toBeNull();
    const d = docFromValue(doc);
    const afterCard = d.child(0).nodeSize + d.child(1).nodeSize + d.child(2).nodeSize + 3;
    expect(selectedText(selecting(2, afterCard))).toBeNull();
  });
});

describe("replaceSelectedText", () => {
  it("puts Markdown back in the same paragraph, with its marks and links", () => {
    const state = selecting(1, firstEnd());
    const read = selectedText(state)!;
    const tr = replaceSelectedText(state, read, "Pick **ice** and see [the guide](https://example.test/guide) and `code`.")!;
    const out = valueFromDoc(tr.doc);
    expect(out.content!.length).toBe(4);
    expect(out.content![0].content).toEqual([
      { type: "text", text: "Pick " },
      { type: "text", text: "ice", marks: [{ type: "strong" }] },
      { type: "text", text: " and see " },
      { type: "text", text: "the guide", marks: [{ type: "link", attrs: { href: "https://example.test/guide" } }] },
      { type: "text", text: " and " },
      { type: "text", text: "code", marks: [{ type: "code" }] },
      { type: "text", text: "." },
    ]);
    expect(out.content![2]).toMatchObject({ type: "card", attrs: { id: "c1" } });
  });

  it("round-trips what it read unchanged", () => {
    const state = selecting(1, firstEnd());
    const read = selectedText(state)!;
    const tr = replaceSelectedText(state, read, read.markdown)!;
    expect(valueFromDoc(tr.doc)).toEqual(valueFromDoc(state.doc));
  });

  it("several paragraphs become paragraphs; the text around the selection stays", () => {
    const state = selecting(5, 9);
    const read = selectedText(state)!;
    expect(read.text).toBe("the ");
    const tr = replaceSelectedText(state, read, "one\n\ntwo\n")!;
    const out = valueFromDoc(tr.doc);
    expect(out.content![0].content).toEqual([{ type: "text", text: "Use one" }]);
    expect(out.content![1].content![0]).toEqual({ type: "text", text: "two " });
  });

  it("refuses when the text changed since it was read, and never writes an unsafe link", () => {
    const state = selecting(1, firstEnd());
    const read = selectedText(state)!;
    const edited = state.apply(state.tr.insertText("X", 2));
    expect(replaceSelectedText(edited, read, "new")).toBeNull();
    const tr = replaceSelectedText(state, read, "[click](javascript:alert(1))")!;
    expect(valueFromDoc(tr.doc).content![0].content).toEqual([{ type: "text", text: "click" }]);
  });
});

describe("selectionTools in the toolbar", () => {
  it("offers the app's tool on a text selection; it reads Markdown and replaces as one step", async () => {
    const { container } = render(Editor, { value: structuredClone(doc), tools: true });
    for (let i = 0; i < 100 && !container.querySelector(".ProseMirror"); i++) await wait(20);
    const pm = container.querySelector<HTMLElement>(".ProseMirror")!;
    pm.focus();
    const strong = pm.querySelector("strong")!.firstChild!;
    const range = document.createRange();
    range.setStart(strong, 0);
    range.setEnd(strong, 3);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    await wait(30);
    const tool = screen.getByRole("button", { name: "Shout" });
    tool.click();
    await tick();
    await wait(10);
    expect(screen.getByTestId("read").textContent).toBe("**ice**");
    const value = JSON.parse(screen.getByTestId("json").textContent!) as EditorDoc;
    expect(value.content![0].content!.slice(0, 4)).toEqual([
      { type: "text", text: "Use the " },
      { type: "text", text: "ice", marks: [{ type: "strong" }] },
      { type: "text", text: "!" },
      { type: "text", text: " team", marks: [{ type: "strong" }] },
    ]);
  });
});
