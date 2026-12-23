/**
 * tallao/editor — the document as HTML, without the editor
 *
 * `renderHTML` turns a BlockEditor value into HTML with plain string building: no DOM and no
 * ProseMirror, so it runs on a server, in a worker or in a test. Text and attributes are escaped,
 * and a link keeps its `href` only when it is http(s), mailto, tel, relative or an in-page anchor.
 * The output is safe to put in a page as it is.
 */
import type { CardAttrs, EditorDoc, EditorMark, EditorNode, EditorRun } from "./types";

export interface RenderOptions {
  /**
   * HTML for a card. By default an empty `<div data-ta-card="kind">` that a page can fill in;
   * return your own markup (escape what you put in it) to render cards on the server, or null
   * for the default.
   */
  card?: (card: CardAttrs) => string | null | undefined;
}

/** The card kind a block this editor does not know is kept under, inside the editor. */
export const UNKNOWN_KIND = "tallao:unknown";

/**
 * The card kind HTML is kept under when `parseHTML` meets an element the editor cannot edit (a
 * table, an image, a figure, an embed): `data.html` is that element's markup, as it came.
 * `renderHTML` does not print it unless you ask (`card` option), since it is not sanitized here.
 */
export const HTML_KIND = "tallao:html";

/**
 * Inline HTML elements `parseHTML` keeps as marks (type `"html"`, attrs `{ tag, attrs }`) and
 * `renderHTML` writes back, with only their `id`, `class`, `title`, `lang`, `dir` and `datetime`
 * attributes.
 */
export const INLINE_HTML_TAGS = ["mark", "sup", "sub", "abbr", "u", "small", "kbd", "samp", "q", "cite", "ins", "dfn", "time", "span"];
export const INLINE_HTML_ATTRS = ["id", "class", "title", "lang", "dir", "datetime"];

/** The opening tag of a kept inline HTML mark, or null when it is not one this kit writes. */
export function inlineHTMLTag(mark: EditorMark): { open: string; close: string } | null {
  const tag = String(mark.attrs?.tag ?? "").toLowerCase();
  if (mark.type !== "html" || !INLINE_HTML_TAGS.includes(tag)) return null;
  const given = (mark.attrs?.attrs ?? {}) as Record<string, unknown>;
  const attrs = INLINE_HTML_ATTRS.filter((k) => typeof given[k] === "string")
    .map((k) => ` ${k}="${escapeHTML(given[k] as string)}"`)
    .join("");
  return { open: `<${tag}${attrs}>`, close: `</${tag}>` };
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHTML(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** The link target, or `null` when it is not one a page should follow (javascript:, data:…). */
export function safeHref(href: unknown): string | null {
  if (typeof href !== "string") return null;
  const value = href.trim();
  if (!value) return null;
  if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
  // Relative (`/blog/x`, `./x`, `x`), query and anchor; a scheme of any other kind is refused.
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  if (value.startsWith("//")) return null;
  return value;
}

function wrapMark(mark: EditorMark, inner: string): string {
  switch (mark.type) {
    case "strong":
      return `<strong>${inner}</strong>`;
    case "em":
      return `<em>${inner}</em>`;
    case "strike":
      return `<s>${inner}</s>`;
    case "code":
      return `<code>${inner}</code>`;
    case "link": {
      const href = safeHref(mark.attrs?.href);
      if (!href) return inner;
      const external = /^https?:/i.test(href) ? ' rel="noopener noreferrer"' : "";
      return `<a href="${escapeHTML(href)}"${external}>${inner}</a>`;
    }
    case "html": {
      const tag = inlineHTMLTag(mark);
      return tag ? `${tag.open}${inner}${tag.close}` : inner;
    }
    default:
      // A mark this renderer does not know keeps its text.
      return inner;
  }
}

/**
 * The visible text of an inline element this renderer does not know (a mention, an emoji
 * node): its text, its children's, or a label it carries.
 */
export function inlineText(node: EditorNode | null | undefined): string {
  if (!node) return "";
  if (typeof node.text === "string") return node.text;
  const fromChildren = (node.content ?? []).map(inlineText).join("");
  if (fromChildren) return fromChildren;
  const a = node.attrs ?? {};
  for (const key of ["text", "label", "title", "name", "alt"]) if (typeof a[key] === "string") return a[key] as string;
  return "";
}

function inline(node: EditorNode): string {
  if (node.type === "text") {
    let out = escapeHTML(node.text ?? "");
    // The first mark is the outermost one, as ProseMirror orders them.
    for (const mark of [...(node.marks ?? [])].reverse()) out = wrapMark(mark, out);
    return out;
  }
  if (node.type === "hard_break") return "<br>";
  // An inline element this renderer does not know keeps its text.
  return node.content?.length ? children(node) : escapeHTML(inlineText(node));
}

function children(node: EditorNode, opts: RenderOptions = {}): string {
  return (node.content ?? []).map((child) => render(child, opts)).join("");
}

function defaultCard(card: CardAttrs): string {
  const id = card.id ? ` data-ta-card-id="${escapeHTML(card.id)}"` : "";
  return `<div data-ta-card="${escapeHTML(card.kind)}"${id}></div>`;
}

export function cardAttrs(node: EditorNode): CardAttrs {
  const a = node.attrs ?? {};
  return {
    kind: typeof a.kind === "string" ? a.kind : "",
    data: a.data ?? null,
    id: typeof a.id === "string" ? a.id : null,
  };
}

function render(node: EditorNode, opts: RenderOptions): string {
  switch (node.type) {
    case "paragraph":
      return `<p>${(node.content ?? []).map(inline).join("")}</p>`;
    case "heading": {
      const level = Math.min(Math.max(Number(node.attrs?.level) || 2, 2), 4);
      return `<h${level}>${(node.content ?? []).map(inline).join("")}</h${level}>`;
    }
    case "blockquote":
      return `<blockquote>${children(node, opts)}</blockquote>`;
    case "bullet_list":
      return `<ul>${children(node, opts)}</ul>`;
    case "ordered_list": {
      const order = Number(node.attrs?.order) || 1;
      return order === 1 ? `<ol>${children(node, opts)}</ol>` : `<ol start="${order}">${children(node, opts)}</ol>`;
    }
    case "list_item":
      return `<li>${children(node, opts)}</li>`;
    case "code_block":
      return `<pre><code>${escapeHTML((node.content ?? []).map((t) => t.text ?? "").join(""))}</code></pre>`;
    case "horizontal_rule":
      return "<hr>";
    case "card":
      {
        const attrs = cardAttrs(node);
        return opts.card?.(attrs) ?? defaultCard(attrs);
      }
    case "text":
    case "hard_break":
      return inline(node);
    default:
      // A block this renderer does not know: its children, if it has any.
      return children(node, opts);
  }
}

/** The document as HTML. */
export function renderHTML(doc: EditorDoc | null | undefined, opts: RenderOptions = {}): string {
  if (!doc || !Array.isArray(doc.content)) return "";
  return doc.content.map((node) => render(node, opts)).join("");
}

/**
 * The document cut at its cards: runs of text blocks and the cards between them, in order.
 * A store that keeps an article as a list of blocks (a rich-text block, a tier list, more text)
 * saves each run as one block: `renderHTML({ type: "doc", content: run.content })` for a text run.
 * HTML kept by `parseHTML` (`HTML_KIND` cards) belongs to the text around it and stays in its run.
 */
export function splitBlocks(doc: EditorDoc | null | undefined): EditorRun[] {
  const runs: EditorRun[] = [];
  let text: EditorNode[] = [];
  for (const node of doc?.content ?? []) {
    if (node.type === "card" && node.attrs?.kind !== HTML_KIND) {
      if (text.length) runs.push({ type: "text", content: text });
      text = [];
      runs.push({ type: "card", ...cardAttrs(node) });
    } else {
      text.push(node);
    }
  }
  if (text.length) runs.push({ type: "text", content: text });
  return runs;
}

/** The plain text of the document (for a word count or a search index). */
export function plainText(doc: EditorDoc | null | undefined): string {
  const out: string[] = [];
  const walk = (node: EditorNode) => {
    if (node.type === "text") out.push(node.text ?? "");
    else if (node.type === "hard_break") out.push("\n");
    (node.content ?? []).forEach(walk);
    if (node.type !== "text" && node.type !== "hard_break" && node.type !== "list_item") out.push("\n");
  };
  (doc?.content ?? []).forEach(walk);
  return out.join("").replace(/\n{3,}/g, "\n\n").trim();
}
