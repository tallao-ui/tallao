/**
 * parseHTML and the trip a CMS makes with it: an article stored as a list of blocks (rich text as
 * HTML, and cards), opened in the editor, and saved back as blocks. The blocks here have the shape
 * a Kitsuden blog post has ({ id, type, data, order }, rich text as `richtext`).
 */
import { HTML_KIND, parseHTML, renderHTML, splitBlocks, type EditorDoc, type EditorNode } from "$lib/editor";

interface Block {
  id: string;
  type: string;
  data: Record<string, unknown>;
  order?: number;
}

/** Blocks → one editor value; the ids of the text blocks, in order, to keep them on save. */
async function fromBlocks(blocks: Block[]) {
  const content: EditorNode[] = [];
  const textIds: string[] = [];
  for (const b of [...blocks].sort((a, z) => (a.order ?? 0) - (z.order ?? 0))) {
    if (b.type === "richtext") {
      textIds.push(b.id);
      content.push(...(await parseHTML(String(b.data.content ?? ""))).content);
    } else {
      content.push({ type: "card", attrs: { kind: b.type, data: b.data, id: b.id } });
    }
  }
  return { value: { type: "doc", content } as EditorDoc, textIds };
}

/** The editor value → blocks: each run of text is one `richtext` block in HTML. */
function toBlocks(value: EditorDoc, textIds: string[]): Block[] {
  let t = 0;
  return splitBlocks(value).map((run, order) =>
    run.type === "text"
      ? {
          id: textIds[t++] ?? `new-${order}`,
          type: "richtext",
          order,
          data: {
            format: "html",
            content: renderHTML(
              { type: "doc", content: run.content },
              { card: (c) => (c.kind === HTML_KIND ? String((c.data as { html?: string })?.html ?? "") : null) },
            ),
          },
        }
      : { id: run.id ?? `new-${order}`, type: run.kind, order, data: (run.data ?? {}) as Record<string, unknown> },
  );
}

const html =
  '<h2>Patch 2.1</h2><p>Read <a href="/blog/notes">the notes</a> and <strong>pull</strong> Ruan<sup>1</sup>.</p>' +
  '<figure><img src="/media/ruan.webp" alt="Ruan"><figcaption>Ruan</figcaption></figure>' +
  "<ul><li>Ice +15%</li></ul>" +
  '<table><tbody><tr><td>S</td><td>Ruan</td></tr></tbody></table>';

const post: Block[] = [
  { id: "t1", type: "richtext", order: 0, data: { format: "html", content: html } },
  { id: "c1", type: "tier-list", order: 1, data: { id: "meta" } },
  { id: "t2", type: "richtext", order: 2, data: { format: "html", content: "<p>That is all.</p>" } },
];

describe("parseHTML", () => {
  it("brings text in as editable blocks and keeps what it cannot edit as HTML cards", async () => {
    const doc = await parseHTML(html);
    const types = doc.content.map((n) => (n.type === "card" ? `card:${n.attrs?.kind}` : n.type));
    expect(types).toEqual(["heading", "paragraph", `card:${HTML_KIND}`, "bullet_list", `card:${HTML_KIND}`]);
    const para = JSON.stringify(doc.content[1]);
    expect(para).toContain('"href":"/blog/notes"');
    expect(para).toContain('"type":"strong"');
    expect(para).toContain('"tag":"sup"');
    expect((doc.content[2].attrs?.data as { html: string }).html).toContain('<img src="/media/ruan.webp" alt="Ruan">');
  });

  it("drops a link a page should not follow and keeps its text", async () => {
    const doc = await parseHTML('<p><a href="javascript:alert(1)">click</a></p>');
    expect(doc.content).toEqual([{ type: "paragraph", content: [{ type: "text", text: "click" }] }]);
  });
});

describe("blocks → editor → blocks", () => {
  it("keeps every block's id, type and order, the cards' data, and the HTML it cannot edit", async () => {
    const { value, textIds } = await fromBlocks(post);
    const saved = toBlocks(value, textIds);
    expect(saved.map((b) => [b.id, b.type, b.order])).toEqual([
      ["t1", "richtext", 0],
      ["c1", "tier-list", 1],
      ["t2", "richtext", 2],
    ]);
    expect(saved[1].data).toEqual({ id: "meta" });
    const out = String(saved[0].data.content);
    expect(out).toContain("<h2>Patch 2.1</h2>");
    expect(out).toContain('<a href="/blog/notes">the notes</a>');
    expect(out).toContain("<strong>pull</strong>");
    expect(out).toContain("Ruan<sup>1</sup>.");
    expect(out).toContain('<figure><img src="/media/ruan.webp" alt="Ruan"><figcaption>Ruan</figcaption></figure>');
    expect(out).toContain("<table><tbody><tr><td>S</td><td>Ruan</td></tr></tbody></table>");
    expect(out).toContain("<ul><li><p>Ice +15%</p></li></ul>");
    expect(saved[2].data.content).toBe("<p>That is all.</p>");

    // A second trip changes nothing more: what the editor writes, it reads back the same.
    const again = toBlocks((await fromBlocks(saved)).value, textIds);
    expect(again).toEqual(saved);
  });
});
