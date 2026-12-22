import { render } from "svelte/server";

import BlockEditor from "$lib/editor/block-editor.svelte";
import { plainText, renderHTML, safeHref, splitBlocks, type EditorDoc } from "$lib/editor";

const doc: EditorDoc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Tiers <2.1>" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Read " },
        { type: "text", text: "this", marks: [{ type: "strong" }, { type: "link", attrs: { href: "https://example.com/a?b=1&c=2" } }] },
        { type: "text", text: " and " },
        { type: "text", text: "that", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
      ],
    },
    { type: "card", attrs: { kind: "tier-list", data: { id: "meta" }, id: "c1" } },
    { type: "bullet_list", content: [{ type: "list_item", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }] }] },
    { type: "ordered_list", attrs: { order: 3 }, content: [{ type: "list_item", content: [{ type: "paragraph", content: [{ type: "text", text: "Three" }] }] }] },
    { type: "code_block", content: [{ type: "text", text: "a < b" }] },
    { type: "horizontal_rule" },
    { type: "bracket", attrs: { event: "cup" }, content: [{ type: "text", text: "kept" }] },
  ],
};

describe("renderHTML", () => {
  it("escapes text, keeps safe links and drops unsafe ones", () => {
    const html = renderHTML(doc);
    expect(html).toContain("<h2>Tiers &lt;2.1&gt;</h2>");
    // Marks nest in the order they are listed.
    expect(html).toContain('<strong><a href="https://example.com/a?b=1&amp;c=2" rel="noopener noreferrer">this</a></strong>');
    expect(html).not.toContain("javascript:");
    expect(html).toContain(" and that");
    expect(html).toContain('<ol start="3">');
    expect(html).toContain("<pre><code>a &lt; b</code></pre>");
    expect(html).toContain("<hr>");
    // A block from another format keeps its text.
    expect(html.endsWith("kept")).toBe(true);
  });

  it("marks cards for the page to fill, or lets the page draw them", () => {
    expect(renderHTML(doc)).toContain('data-ta-card="tier-list"');
    const html = renderHTML(doc, { card: (c) => (c.kind === "tier-list" ? `<figure>${(c.data as { id: string }).id}</figure>` : null) });
    expect(html).toContain("<figure>meta</figure>");
  });

  it("splits the text between cards and gives plain text", () => {
    const runs = splitBlocks(doc);
    expect(runs.map((r) => r.type)).toEqual(["text", "card", "text"]);
    expect(plainText(doc)).toContain("Read this and that");
    // Plain text is not HTML: nothing is escaped.
    expect(plainText(doc)).toContain("a < b");
  });

  it("accepts web, mail and relative links only", () => {
    expect(safeHref("https://a.b")).toBe("https://a.b");
    expect(safeHref("/blog/x")).toBe("/blog/x");
    expect(safeHref("#top")).toBe("#top");
    expect(safeHref("mailto:a@b.c")).toBe("mailto:a@b.c");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref(" JaVaScRiPt:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,x")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
  });
});

describe("BlockEditor on the server", () => {
  it("renders the value as HTML and the hidden input, without loading ProseMirror, the same every time", () => {
    const { body } = render(BlockEditor, { props: { value: doc, name: "body" } });
    expect(body).toContain("ta-editor-static");
    expect(body).toContain("<h2>Tiers &lt;2.1&gt;</h2>");
    expect(body).toMatch(/<input type="hidden" name="body"/);
    expect(body).not.toContain("ProseMirror");
    expect(render(BlockEditor, { props: { value: doc, name: "body" } }).body).toBe(body);
  });
});

describe("renderHTML with what it does not know", () => {
  it("keeps the text of an unknown inline element and of text under an unknown mark", () => {
    const html = renderHTML({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Hi " },
            { type: "mention", attrs: { id: "u1", label: "@Vex <3" } },
            { type: "text", text: " gold", marks: [{ type: "highlight" }] },
          ],
        },
      ],
    });
    expect(html).toBe("<p>Hi @Vex &lt;3 gold</p>");
  });
});
