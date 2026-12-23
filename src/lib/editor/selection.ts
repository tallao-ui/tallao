/**
 * tallao/editor — the selected text, for an app that rewrites it (AI, a thesaurus, a translator)
 * ============================================================================
 *
 * `selectedText` reads what is selected as plain text and as Markdown: bold `**`, italic `*`,
 * strikethrough `~~`, code `` ` `` and links `[text](href)`, one paragraph per textblock with a
 * blank line between them. That is the form a language model keeps best, links included.
 *
 * `replaceSelectedText` puts Markdown of that same form back where the selection was, as one step
 * of the history (Mod+Z undoes it). It refuses when the text there is no longer what was read (the
 * person kept writing while the app was busy), and it never writes an unsafe link.
 *
 * Only plain text is offered: a selection with a card, a code block, a divider or an element the
 * editor keeps but does not edit is `null`, because Markdown could not give it back intact.
 *
 * Loaded with setup.ts, in the browser only.
 */
import { Fragment, Slice, type Mark, type MarkType, type Node as PMNode, type Schema } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";

import { safeHref } from "./html";
import type { SelectedText } from "./types";

/** The order marks open in: a link outermost, code innermost (Markdown inside code is literal). */
const ORDER = ["link", "strong", "em", "strike", "code"] as const;
type MarkName = (typeof ORDER)[number];
const OPEN: Record<Exclude<MarkName, "link">, string> = { strong: "**", em: "*", strike: "~~", code: "`" };

/** Characters that would read as Markdown in plain text. */
const SPECIAL = /[\\`*_~[\]]/g;

const isPlainBlock = (node: PMNode) => node.isTextblock && node.type.spec.code !== true;

/** One textblock's inline content between two offsets, as Markdown. */
function inlineMarkdown(block: PMNode, from: number, to: number): string {
  let out = "";
  const open: Mark[] = [];
  const close = (n: number) => {
    while (open.length > n) {
      const m = open.pop()!;
      out += m.type.name === "link" ? `](${String(m.attrs.href).replace(/[()\s]/g, encodeURIComponent)})` : OPEN[m.type.name as Exclude<MarkName, "link">];
    }
  };
  block.nodesBetween(from, to, (node, pos) => {
    if (!node.isInline) return true;
    const start = Math.max(from, pos);
    const end = Math.min(to, pos + node.nodeSize);
    const marks = ORDER.map((name) => node.marks.find((m) => m.type.name === name)).filter((m): m is Mark => !!m);
    let keep = 0;
    while (keep < open.length && keep < marks.length && open[keep].eq(marks[keep])) keep++;
    close(keep);
    for (const m of marks.slice(keep)) {
      out += m.type.name === "link" ? "[" : OPEN[m.type.name as Exclude<MarkName, "link">];
      open.push(m);
    }
    if (node.isText) {
      const text = node.text!.slice(start - pos, end - pos);
      out += marks.some((m) => m.type.name === "code") ? text : text.replace(SPECIAL, "\\$&");
    } else if (node.type.name === "hard_break") {
      out += "\n";
    }
    return false;
  });
  close(0);
  return out;
}

/** The textblocks the selection touches, or null when it holds anything that is not plain text. */
function blocksOf(state: EditorState): { node: PMNode; pos: number }[] | null {
  const { from, to, empty } = state.selection;
  if (empty) return null;
  const blocks: { node: PMNode; pos: number }[] = [];
  let ok = true;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!ok) return false;
    if (node.isTextblock) {
      if (!isPlainBlock(node)) ok = false;
      else {
        node.forEach((child) => {
          if (child.isInline && !child.isText && child.type.name !== "hard_break") ok = false;
        });
        blocks.push({ node, pos });
      }
      return false;
    }
    // Lists and quotes hold textblocks; an atom (a card, a divider) cannot be written as text.
    if (node.isAtom || node.isLeaf) ok = false;
    return ok;
  });
  if (!ok || blocks.length === 0) return null;
  // Across blocks, only sibling paragraphs and headings: a rewrite there cannot break a list.
  if (blocks.length > 1) {
    const $from = state.doc.resolve(from);
    const $to = state.doc.resolve(to);
    if ($from.depth !== $to.depth || $from.node($from.depth - 1) !== $to.node($to.depth - 1)) return null;
  }
  return blocks;
}

/** What is selected, as text and as Markdown; null for an empty or a non-text selection. */
export function selectedText(state: EditorState): SelectedText | null {
  const { from, to } = state.selection;
  const blocks = blocksOf(state);
  if (!blocks) return null;
  const parts = blocks.map(({ node, pos }) => {
    const start = Math.max(0, from - pos - 1);
    const end = Math.min(node.content.size, to - pos - 1);
    return inlineMarkdown(node, start, end);
  });
  return {
    text: state.doc.textBetween(from, to, "\n\n", "\n"),
    markdown: parts.join("\n\n"),
    from,
    to,
    blocks: blocks.length,
  };
}

// ── Markdown back into the document ─────────────────────────────────────────

interface Run {
  text: string;
  marks: readonly Mark[];
}

/** The index of the closing `delim` after `start`, or -1. Escaped characters do not close. */
function closing(src: string, delim: string, start: number): number {
  for (let i = start; i < src.length; i++) {
    if (src[i] === "\\") {
      i++;
      continue;
    }
    if (src.startsWith(delim, i) && i > start) {
      // A single `*` must not be the start of `**`.
      if (delim === "*" && (src[i + 1] === "*" || src[i - 1] === "*")) continue;
      return i;
    }
  }
  return -1;
}

/** The `)` that closes a link target opened at `start` (balanced parentheses allowed). */
function closingParen(src: string, start: number): number {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")") {
      if (depth === 0) return i;
      depth--;
    } else if (src[i] === "\n") return -1;
  }
  return -1;
}

/** The `]` that closes a link text opened at `start`, followed by `(`. */
function closingBracket(src: string, start: number): number {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === "\\") {
      i++;
      continue;
    }
    if (src[i] === "[") depth++;
    else if (src[i] === "]") {
      if (depth === 0) return src[i + 1] === "(" ? i : -1;
      depth--;
    }
  }
  return -1;
}

function parseInline(src: string, schema: Schema, marks: readonly Mark[], out: Run[]): void {
  const M = schema.marks;
  let text = "";
  const flush = () => {
    if (text) out.push({ text, marks });
    text = "";
  };
  const wrap = (type: MarkType | undefined, attrs?: Record<string, unknown>) => (type ? type.create(attrs).addToSet(marks) : marks);
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "\\" && i + 1 < src.length && /[\\`*_~[\]()]/.test(src[i + 1])) {
      text += src[i + 1];
      i += 2;
      continue;
    }
    if (c === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push({ text: src.slice(i + 1, end), marks: wrap(M.code) });
        i = end + 1;
        continue;
      }
    }
    if (c === "[") {
      const mid = closingBracket(src, i + 1);
      const end = mid > 0 ? closingParen(src, mid + 2) : -1;
      if (end > 0) {
        flush();
        const href = safeHref(src.slice(mid + 2, end).trim());
        parseInline(src.slice(i + 1, mid), schema, href ? wrap(M.link, { href }) : marks, out);
        i = end + 1;
        continue;
      }
    }
    const pair = src.startsWith("**", i) ? "**" : src.startsWith("~~", i) ? "~~" : c === "*" || c === "_" ? c : "";
    if (pair) {
      const end = closing(src, pair, i + pair.length);
      if (end > 0) {
        flush();
        const type = pair === "**" ? M.strong : pair === "~~" ? M.strike : M.em;
        parseInline(src.slice(i + pair.length, end), schema, wrap(type), out);
        i = end + pair.length;
        continue;
      }
    }
    text += c;
    i++;
  }
  flush();
}

/** Markdown of the `selectedText` form as paragraphs: inline marks and links, blank lines between. */
export function markdownSlice(markdown: string, schema: Schema): Slice {
  const paragraphs = markdown
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((p) => p.replace(/^\n+|\n+$/g, ""))
    .filter((p) => p.trim() !== "");
  const nodes = paragraphs.map((p) => {
    const runs: Run[] = [];
    parseInline(p, schema, [], runs);
    const inline: PMNode[] = [];
    for (const r of runs) {
      r.text.split("\n").forEach((piece, n) => {
        if (n > 0 && schema.nodes.hard_break) inline.push(schema.nodes.hard_break.create());
        if (piece) inline.push(schema.text(piece, r.marks));
      });
    }
    return schema.nodes.paragraph.create(null, inline);
  });
  // Open on both sides: the first and last paragraphs join the blocks the selection began and
  // ended in, as a paste does, so a rewrite inside one paragraph stays in it.
  return new Slice(Fragment.from(nodes), 1, 1);
}

/**
 * Replaces the text `read` came from with `markdown`, when that text is still there. Returns the
 * transaction, or null (nothing to do, or the text changed since it was read).
 */
export function replaceSelectedText(state: EditorState, read: SelectedText, markdown: string): Transaction | null {
  if (read.to > state.doc.content.size || read.from >= read.to) return null;
  if (state.doc.textBetween(read.from, read.to, "\n\n", "\n") !== read.text) return null;
  // The spaces at the edges are the selection's, not the rewrite's: a model trims or adds them.
  const lead = /^[ \t]*/.exec(read.text)![0];
  const trail = /[ \t]*$/.exec(read.text)![0];
  const body = markdown.trim();
  if (!body) return null;
  const slice = markdownSlice(lead + body + trail, state.schema);
  if (slice.content.size === 0) return null;
  const tr = state.tr.replaceRange(read.from, read.to, slice);
  return tr.scrollIntoView();
}
