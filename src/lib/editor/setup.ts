/**
 * tallao/editor — the ProseMirror side
 *
 * Loaded by BlockEditor in the browser only (a dynamic import after mount), so importing
 * `tallao/editor` on a server, or rendering with `renderHTML`, never pulls ProseMirror in.
 * Nothing here touches the page at import time.
 */
import { baseKeymap, chainCommands, exitCode, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { history, redo, undo } from "prosemirror-history";
import { InputRule, inputRules, textblockTypeInputRule, undoInputRule, wrappingInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { DOMParser as PMDOMParser, Fragment, Schema, type MarkType, type Node as PMNode, type NodeType } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import {
  EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type Command,
  type Transaction,
} from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

import { HTML_KIND, INLINE_HTML_ATTRS, INLINE_HTML_TAGS, UNKNOWN_KIND, inlineHTMLTag, inlineText as keptText, safeHref } from "./html";
import type { EditorDoc, EditorMark, EditorNode } from "./types";

/* ---------------------------------------------------------------- schema */

/** Elements with no place in this schema: kept whole as HTML cards instead of losing them. */
const KEPT_HTML_TAGS = [
  "table", "figure", "img", "picture", "video", "audio", "iframe", "embed", "object",
  "details", "dl", "aside", "section", "article", "header", "footer", "div", "form", "math", "svg", "canvas",
];

export const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      group: "block",
      content: "inline*",
      parseDOM: [{ tag: "p" }],
      toDOM: () => ["p", 0],
    },
    heading: {
      group: "block",
      content: "inline*",
      attrs: { level: { default: 2 } },
      defining: true,
      parseDOM: [
        { tag: "h1", attrs: { level: 2 } },
        { tag: "h2", attrs: { level: 2 } },
        { tag: "h3", attrs: { level: 3 } },
        { tag: "h4", attrs: { level: 3 } },
        { tag: "h5", attrs: { level: 3 } },
        { tag: "h6", attrs: { level: 3 } },
      ],
      toDOM: (node) => [`h${node.attrs.level === 3 ? 3 : 2}`, 0],
    },
    blockquote: {
      group: "block",
      content: "block+",
      defining: true,
      parseDOM: [{ tag: "blockquote" }],
      toDOM: () => ["blockquote", 0],
    },
    code_block: {
      group: "block",
      content: "text*",
      marks: "",
      code: true,
      defining: true,
      parseDOM: [{ tag: "pre", preserveWhitespace: "full" }],
      toDOM: () => ["pre", ["code", 0]],
    },
    horizontal_rule: {
      group: "block",
      parseDOM: [{ tag: "hr" }],
      toDOM: () => ["hr"],
    },
    bullet_list: {
      group: "block",
      content: "list_item+",
      parseDOM: [{ tag: "ul" }],
      toDOM: () => ["ul", 0],
    },
    ordered_list: {
      group: "block",
      content: "list_item+",
      attrs: { order: { default: 1 } },
      parseDOM: [{ tag: "ol", getAttrs: (dom) => ({ order: Number((dom as HTMLElement).getAttribute("start")) || 1 }) }],
      toDOM: (node) => (node.attrs.order === 1 ? ["ol", 0] : ["ol", { start: node.attrs.order }, 0]),
    },
    list_item: {
      content: "paragraph block*",
      defining: true,
      parseDOM: [{ tag: "li" }],
      toDOM: () => ["li", 0],
    },
    card: {
      group: "block",
      atom: true,
      selectable: true,
      draggable: true,
      attrs: { kind: { default: "" }, data: { default: null }, id: { default: null } },
      parseDOM: [
        {
          tag: "div[data-ta-card]",
          getAttrs: (dom) => {
            const el = dom as HTMLElement;
            let data: unknown = null;
            try {
              data = JSON.parse(el.getAttribute("data-ta-card-data") ?? "null");
            } catch {
              data = null;
            }
            return { kind: el.getAttribute("data-ta-card") ?? "", data, id: el.getAttribute("data-ta-card-id") };
          },
        },
        // HTML the editor cannot edit (pasted or opened with parseHTML) is kept as it came.
        ...KEPT_HTML_TAGS.map((tag) => ({
          tag,
          priority: 10,
          getAttrs: (dom: HTMLElement | string) => ({ kind: HTML_KIND, data: { html: (dom as HTMLElement).outerHTML }, id: null }),
        })),
      ],
      // Copying a card keeps it: the clipboard HTML carries its kind and data.
      toDOM: (node) => [
        "div",
        {
          "data-ta-card": node.attrs.kind,
          "data-ta-card-id": node.attrs.id ?? undefined,
          "data-ta-card-data": JSON.stringify(node.attrs.data ?? null),
        },
      ],
    },
    text: { group: "inline" },
    hard_break: {
      inline: true,
      group: "inline",
      selectable: false,
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
    },
    // An inline element this editor does not know (a mention, an embed in the line): shown as
    // its text, locked, and given back unchanged in the value.
    kept_inline: {
      inline: true,
      group: "inline",
      atom: true,
      selectable: true,
      attrs: { node: { default: null } },
      parseDOM: [
        {
          tag: "span[data-ta-kept-inline]",
          getAttrs: (dom) => {
            try {
              return { node: JSON.parse((dom as HTMLElement).getAttribute("data-ta-kept-inline") ?? "null") };
            } catch {
              return false;
            }
          },
        },
      ],
      toDOM: (node) => [
        "span",
        {
          class: "ta-editor-kept-inline",
          contenteditable: "false",
          "data-ta-kept-inline": JSON.stringify(node.attrs.node),
          title: String((node.attrs.node as EditorNode | null)?.type ?? ""),
        },
        keptText(node.attrs.node as EditorNode | null) || "\u2060",
      ],
    },
  },
  marks: {
    link: {
      attrs: { href: {} },
      inclusive: false,
      parseDOM: [
        {
          tag: "a[href]",
          getAttrs: (dom) => {
            const href = safeHref((dom as HTMLElement).getAttribute("href"));
            return href ? { href } : false;
          },
        },
      ],
      toDOM: (mark) => ["a", { href: safeHref(mark.attrs.href) ?? undefined, rel: "noopener noreferrer" }, 0],
    },
    strong: {
      parseDOM: [
        { tag: "strong" },
        // Google Docs wraps everything in <b style="font-weight:normal">.
        { tag: "b", getAttrs: (dom) => (dom as HTMLElement).style.fontWeight !== "normal" && null },
        { style: "font-weight=bold" },
        { style: "font-weight", getAttrs: (v) => /^(bold(er)?|[6-9]\d{2,})$/.test(v as string) && null },
      ],
      toDOM: () => ["strong", 0],
    },
    em: {
      parseDOM: [{ tag: "em" }, { tag: "i" }, { style: "font-style=italic" }],
      toDOM: () => ["em", 0],
    },
    strike: {
      parseDOM: [{ tag: "s" }, { tag: "del" }, { tag: "strike" }, { style: "text-decoration=line-through" }],
      toDOM: () => ["s", 0],
    },
    code: {
      parseDOM: [{ tag: "code" }],
      toDOM: () => ["code", 0],
    },
    // Formatting this editor does not know (a highlight, a colour, a footnote mark): the text
    // shows it with a faint underline and the value gets the original mark back.
    kept: {
      // `at`: where the mark stood among the text's marks, so it goes back to the same place.
      attrs: { mark: { default: null }, at: { default: null } },
      inclusive: false,
      excludes: "",
      parseDOM: [
        {
          tag: "[data-ta-kept-mark]",
          getAttrs: (dom) => {
            try {
              return { mark: JSON.parse((dom as HTMLElement).getAttribute("data-ta-kept-mark") ?? "null") };
            } catch {
              return false;
            }
          },
        },
        // Inline HTML with no mark of its own here (<sup>, <mark>, <abbr>…), kept with its tag.
        ...INLINE_HTML_TAGS.map((tag) => ({
          tag: tag === "span" ? "span[class]" : tag,
          priority: 10,
          getAttrs: (dom: HTMLElement | string) => {
            const el = dom as HTMLElement;
            const attrs: Record<string, string> = {};
            for (const k of INLINE_HTML_ATTRS) {
              const v = el.getAttribute(k);
              if (v !== null) attrs[k] = v;
            }
            return { mark: { type: "html", attrs: { tag, attrs } } };
          },
        })),
      ],
      toDOM: (mark) => [
        inlineHTMLTag(mark.attrs.mark as EditorMark) ? String((mark.attrs.mark as EditorMark).attrs?.tag) : "span",
        {
          class: "ta-editor-kept-mark",
          "data-ta-kept-mark": JSON.stringify(mark.attrs.mark),
          title: String((mark.attrs.mark as EditorMark | null)?.type ?? ""),
        },
        0,
      ],
    },
  },
});

const N = schema.nodes;
const M = schema.marks;

/* ----------------------------------------------------- value in and out */

export { HTML_KIND, UNKNOWN_KIND };

/** A mark the schema can hold as it is: a known type with valid attributes (a safe link). */
function knownMark(m: EditorMark): boolean {
  if (!(m.type in M) || m.type === "kept") return false;
  if (m.type === "link") return !!safeHref(m.attrs?.href);
  return true;
}

function cleanMarks(marks: EditorMark[] | undefined): EditorMark[] | undefined {
  const kept = (marks ?? []).map((m, at) => (knownMark(m) ? m : { type: "kept", attrs: { mark: m, at } }));
  return kept.length ? kept : undefined;
}

function cleanInline(node: EditorNode): EditorNode[] {
  if (node.type === "text") return node.text ? [{ ...node, marks: cleanMarks(node.marks) }] : [];
  if (node.type === "hard_break") return [node];
  // An inline node this editor does not know is kept whole.
  return [{ type: "kept_inline", attrs: { node } }];
}

const keptBlock = (node: EditorNode): EditorNode => ({ type: "card", attrs: { kind: UNKNOWN_KIND, data: { node }, id: null } });

function cleanBlock(node: EditorNode): EditorNode {
  const type = schema.nodes[node.type];
  if (!type || type.isInline || node.type === "doc" || node.type === "list_item" || node.type === "kept_inline") {
    return keptBlock(node);
  }
  let cleaned: EditorNode = node;
  if (type.isTextblock) {
    // Code takes plain text only: anything else in it, and the block is kept as it is.
    if (type.spec.code) {
      const ok = (node.content ?? []).every((c) => c.type === "text" && !c.marks?.length);
      if (!ok) return keptBlock(node);
    } else {
      const content = (node.content ?? []).flatMap(cleanInline);
      cleaned = content.length ? { ...node, content } : { type: node.type, attrs: node.attrs };
    }
  } else if (node.type === "bullet_list" || node.type === "ordered_list") {
    const parts = node.content ?? [];
    // A list the schema cannot hold as it is (no items, something else than items, an item
    // that does not start with a paragraph) is kept whole rather than fixed up.
    const fits = parts.length && parts.every((i) => i.type === "list_item" && i.content?.[0]?.type === "paragraph");
    if (!fits) return keptBlock(node);
    cleaned = { ...node, content: parts.map((i) => ({ ...i, content: (i.content ?? []).map(cleanBlock) })) };
  } else if (node.type === "blockquote") {
    if (!node.content?.length) return keptBlock(node);
    cleaned = { ...node, content: node.content.map(cleanBlock) };
  }
  // A block whose attributes or content the schema refuses is kept as it came, not dropped.
  try {
    schema.nodeFromJSON(cleaned).check();
    return cleaned;
  } catch {
    return keptBlock(node);
  }
}

/** A ProseMirror document from a value; what it does not know is kept, to come back out unchanged. */
export function docFromValue(value: EditorDoc | null | undefined): PMNode {
  const content = (value?.content ?? []).map(cleanBlock);
  return schema.nodeFromJSON({ type: "doc", content: content.length ? content : [{ type: "paragraph" }] });
}

function restoreMarks(marks: EditorMark[] | undefined): EditorMark[] | undefined {
  if (!marks) return marks;
  const out = marks.filter((m) => m.type !== "kept");
  const kept = marks
    .filter((m) => m.type === "kept" && m.attrs?.mark)
    .map((m) => ({ mark: m.attrs!.mark as EditorMark, at: typeof m.attrs!.at === "number" ? m.attrs!.at : Infinity }))
    .sort((a, b) => a.at - b.at);
  for (const { mark, at } of kept) out.splice(Math.min(at, out.length), 0, mark);
  return out;
}

function restore(node: EditorNode): EditorNode[] {
  if (node.type === "card" && node.attrs?.kind === UNKNOWN_KIND && (node.attrs.data as { node?: EditorNode })?.node) {
    return [(node.attrs.data as { node: EditorNode }).node];
  }
  if (node.type === "kept_inline") return node.attrs?.node ? [node.attrs.node as EditorNode] : [];
  const out: EditorNode = { ...node };
  if (node.marks) out.marks = restoreMarks(node.marks);
  if (node.content) out.content = node.content.flatMap(restore);
  return [out];
}

/** The value of a ProseMirror document: what was kept goes back to what it was. */
export function valueFromDoc(doc: PMNode): EditorDoc {
  const json = doc.toJSON() as EditorDoc;
  return { ...json, content: json.content.flatMap(restore) };
}

/* ------------------------------------------------------------ input rules */

function markRule(regexp: RegExp, markType: MarkType): InputRule {
  return new InputRule(regexp, (state, match, start, end) => {
    const inner = match[2];
    if (!inner) return null;
    const lead = match[1] ?? "";
    const from = start + lead.length;
    const tr = state.tr.delete(from, end).insertText(inner, from);
    tr.addMark(from, from + inner.length, markType.create());
    tr.removeStoredMark(markType);
    return tr;
  });
}

const hrRule = new InputRule(/^(?:---|\*\*\*|___)$/, (state, _match, start, end) => {
  const $start = state.doc.resolve(start);
  // Only a top-level paragraph holding nothing but the dashes.
  if ($start.parent.type !== N.paragraph || $start.depth !== 1) return null;
  if ($start.parent.content.size !== end - start) return null;
  const blockStart = $start.before();
  const blockEnd = $start.after();
  const tr = state.tr.replaceWith(blockStart, blockEnd, [N.horizontal_rule.create(), N.paragraph.create()]);
  tr.setSelection(TextSelection.create(tr.doc, blockStart + 2));
  return tr;
});

function rules() {
  return inputRules({
    rules: [
      textblockTypeInputRule(/^(#{1,3})\s$/, N.heading, (m) => ({ level: m[1].length === 3 ? 3 : 2 })),
      wrappingInputRule(/^\s*>\s$/, N.blockquote),
      wrappingInputRule(/^\s*([-+*])\s$/, N.bullet_list),
      wrappingInputRule(
        /^(\d+)\.\s$/,
        N.ordered_list,
        (m) => ({ order: Number(m[1]) }),
        (m, node) => node.childCount + node.attrs.order === Number(m[1])
      ),
      textblockTypeInputRule(/^```$/, N.code_block),
      hrRule,
      markRule(/(^|[^*\w])\*\*([^*\n]+)\*\*$/, M.strong),
      markRule(/(^|[^*\w])\*([^*\s][^*\n]*)\*$/, M.em),
      markRule(/(^|[^_\w])_([^_\s][^_\n]*)_$/, M.em),
      markRule(/(^|[^~\w])~~([^~\n]+)~~$/, M.strike),
      markRule(/(^|[^`\w])`([^`\n]+)`$/, M.code),
    ],
  });
}

/* --------------------------------------------------------------- commands */

/** Is the mark on across the whole selection (or stored at the cursor)? */
export function markActive(state: EditorState, type: MarkType): boolean {
  const { from, $from, to, empty } = state.selection;
  if (empty) return !!type.isInSet(state.storedMarks ?? $from.marks());
  return state.doc.rangeHasMark(from, to, type);
}

/** The top-level block the selection is in: its position and node. */
export function topBlock(state: EditorState): { pos: number; node: PMNode } | null {
  const sel = state.selection;
  if (sel instanceof NodeSelection && sel.$from.depth === 0) return { pos: sel.from, node: sel.node };
  const { $from } = sel;
  if ($from.depth < 1) return null;
  return { pos: $from.before(1), node: $from.node(1) };
}

/** Moves the top-level block the selection is in up (-1) or down (1). */
export function moveBlock(dir: -1 | 1): Command {
  return (state, dispatch) => {
    const block = topBlock(state);
    if (!block) return false;
    const { pos, node } = block;
    const index = state.doc.resolve(pos).index(0);
    if (dir < 0 && index === 0) return false;
    if (dir > 0 && index >= state.doc.childCount - 1) return false;
    if (dispatch) {
      const sel = state.selection;
      const tr = state.tr.delete(pos, pos + node.nodeSize);
      const target = dir < 0 ? pos - state.doc.child(index - 1).nodeSize : pos + state.doc.child(index + 1).nodeSize;
      tr.insert(target, node);
      const shift = target - pos;
      tr.setSelection(
        sel instanceof NodeSelection
          ? NodeSelection.create(tr.doc, target)
          : TextSelection.create(tr.doc, sel.anchor + shift, sel.head + shift)
      );
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/** Sets or removes (`href` empty) a link on the selection. */
export function setLink(href: string): Command {
  return (state, dispatch) => {
    const { from, to, empty } = state.selection;
    if (empty) return false;
    const safe = safeHref(href);
    if (dispatch) {
      const tr = state.tr.removeMark(from, to, M.link);
      if (safe) tr.addMark(from, to, M.link.create({ href: safe }));
      dispatch(tr);
    }
    return true;
  };
}

/** The link under the selection, if any. */
export function linkAt(state: EditorState): string | null {
  const { $from, from, to } = state.selection;
  let found: string | null = null;
  state.doc.nodesBetween(from, Math.min(Math.max(to, from + 1), state.doc.content.size), (node) => {
    const mark = M.link.isInSet(node.marks);
    if (mark && !found) found = mark.attrs.href as string;
  });
  return found ?? (M.link.isInSet($from.marks())?.attrs.href as string | undefined) ?? null;
}

export type BuiltInBlock =
  | "paragraph"
  | "heading2"
  | "heading3"
  | "bullet_list"
  | "ordered_list"
  | "blockquote"
  | "code_block"
  | "horizontal_rule";

/** Puts an empty paragraph (the one the insert menu was typed in) to `kind`. */
export function applyBlock(kind: BuiltInBlock): Command {
  switch (kind) {
    case "paragraph":
      return setBlockType(N.paragraph);
    case "heading2":
      return setBlockType(N.heading, { level: 2 });
    case "heading3":
      return setBlockType(N.heading, { level: 3 });
    case "bullet_list":
      return wrapInList(N.bullet_list);
    case "ordered_list":
      return wrapInList(N.ordered_list);
    case "blockquote":
      return wrapIn(N.blockquote);
    case "code_block":
      return setBlockType(N.code_block);
    case "horizontal_rule":
      return insertBlock(N.horizontal_rule.create());
  }
}

let cardCount = 0;
/** A new id for a card: time and a counter, enough to tell the cards of one document apart. */
export function newCardId(): string {
  cardCount = (cardCount + 1) % 1_000_000;
  return `c${Date.now().toString(36)}${cardCount.toString(36)}`;
}

/**
 * Puts a block where the cursor is: it replaces the current paragraph when that is empty, or goes
 * after the current top-level block. The cursor goes to a paragraph after it (made if needed).
 */
export function insertBlock(node: PMNode): Command {
  return (state, dispatch) => {
    const block = topBlock(state);
    if (!block) return false;
    if (dispatch) {
      const emptyPara = block.node.type === N.paragraph && block.node.content.size === 0;
      const from = block.pos;
      const to = emptyPara ? block.pos + block.node.nodeSize : from;
      const at = emptyPara ? from : block.pos + block.node.nodeSize;
      const tr = state.tr;
      if (emptyPara) tr.delete(from, to);
      tr.insert(at, node);
      const after = at + node.nodeSize;
      const next = tr.doc.nodeAt(after);
      if (!next || !next.isTextblock) tr.insert(after, N.paragraph.create());
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

export function cardNode(kind: string, data: unknown = null): PMNode {
  return N.card.create({ kind, data, id: newCardId() });
}

/* ------------------------------------------------------------- insert menu */

export interface SlashState {
  active: boolean;
  /** Where the `/` is. */
  from: number;
  /** What was typed after it. */
  query: string;
}

export const slashKey = new PluginKey<SlashState & { dismissedAt: number | null }>("ta-slash");

const SLASH = /(?:^|\s)\/([^\s/]{0,32})$/;

function slashFrom(state: EditorState): { from: number; query: string } | null {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
  const m = SLASH.exec(before);
  if (!m) return null;
  return { from: $from.pos - m[1].length - 1, query: m[1] };
}

export interface SlashHandlers {
  /** A key while the menu is open: return true when the menu used it. */
  onKey: (event: KeyboardEvent) => boolean;
}

function slashPlugin(handlers: SlashHandlers) {
  return new Plugin<SlashState & { dismissedAt: number | null }>({
    key: slashKey,
    state: {
      init: () => ({ active: false, from: 0, query: "", dismissedAt: null }),
      apply(tr, prev, _old, state) {
        const meta = tr.getMeta(slashKey) as { dismiss?: boolean } | undefined;
        const found = slashFrom(state);
        let dismissedAt = prev.dismissedAt === null ? null : tr.mapping.map(prev.dismissedAt);
        if (meta?.dismiss && found) dismissedAt = found.from;
        if (!found) return { active: false, from: 0, query: "", dismissedAt: null };
        if (dismissedAt === found.from) return { active: false, from: found.from, query: found.query, dismissedAt };
        return { active: true, from: found.from, query: found.query, dismissedAt: null };
      },
    },
    props: {
      handleKeyDown(view, event) {
        const s = slashKey.getState(view.state);
        if (!s?.active) return false;
        return handlers.onKey(event);
      },
    },
  });
}

/** Closes the insert menu where it is (until the `/` is typed again). */
export function dismissSlash(view: EditorView): void {
  view.dispatch(view.state.tr.setMeta(slashKey, { dismiss: true }));
}

/** Deletes the `/query` the menu was opened with. */
export function clearSlash(view: EditorView): void {
  const s = slashKey.getState(view.state);
  if (!s) return;
  view.dispatch(view.state.tr.delete(s.from, view.state.selection.from));
}

/* ------------------------------------------------------------- placeholder */

function placeholderPlugin(text: () => string) {
  return new Plugin({
    props: {
      decorations(state) {
        const doc = state.doc;
        const decos: Decoration[] = [];
        const only = doc.childCount === 1 && doc.firstChild?.type === N.paragraph && doc.firstChild.content.size === 0;
        if (only) {
          decos.push(Decoration.node(0, doc.firstChild!.nodeSize, { class: "ta-editor-empty", "data-placeholder": text() }));
        } else {
          const { $from, empty } = state.selection;
          if (empty && $from.parent.type === N.paragraph && $from.parent.content.size === 0 && $from.depth >= 1) {
            const pos = $from.before();
            decos.push(Decoration.node(pos, pos + $from.parent.nodeSize, { class: "ta-editor-empty", "data-placeholder": text() }));
          }
        }
        return DecorationSet.create(doc, decos);
      },
    },
  });
}

/* ------------------------------------------------------------------ keymap */

function keys(onLink: () => boolean) {
  const hardBreak: Command = chainCommands(exitCode, (state, dispatch) => {
    dispatch?.(state.tr.replaceSelectionWith(N.hard_break.create()).scrollIntoView());
    return true;
  });
  return keymap({
    "Mod-z": undo,
    "Shift-Mod-z": redo,
    "Mod-y": redo,
    Backspace: undoInputRule,
    "Mod-b": toggleMark(M.strong),
    "Mod-i": toggleMark(M.em),
    "Mod-e": toggleMark(M.code),
    "Mod-Shift-x": toggleMark(M.strike),
    "Mod-Alt-0": setBlockType(N.paragraph),
    "Mod-Alt-1": setBlockType(N.heading, { level: 2 }),
    "Mod-Alt-2": setBlockType(N.heading, { level: 2 }),
    "Mod-Alt-3": setBlockType(N.heading, { level: 3 }),
    "Shift-Enter": hardBreak,
    "Mod-Enter": exitCode,
    Enter: splitListItem(N.list_item),
    // Tab indents only inside a list; anywhere else it leaves the editor, as in any field.
    Tab: sinkListItem(N.list_item),
    "Shift-Tab": liftListItem(N.list_item),
    "Alt-Shift-ArrowUp": moveBlock(-1),
    "Alt-Shift-ArrowDown": moveBlock(1),
    // With text selected, Mod-k asks for a link; with none it is left to the page (a command palette).
    "Mod-k": (state) => !state.selection.empty && onLink(),
  });
}

/* ------------------------------------------------------------------- state */

export interface CreateOptions {
  value: EditorDoc | null | undefined;
  placeholder: () => string;
  slash: SlashHandlers;
  onLink: () => boolean;
}

export function createState(opts: CreateOptions): EditorState {
  return EditorState.create({
    doc: docFromValue(opts.value),
    plugins: [
      rules(),
      slashPlugin(opts.slash),
      keys(opts.onLink),
      keymap(baseKeymap),
      history(),
      dropCursor({ color: "rgb(var(--ta-accent))", width: 2 }),
      gapCursor(),
      placeholderPlugin(opts.placeholder),
    ],
  });
}

/** The same plugins over another document (a value set from outside). */
export function replaceDoc(state: EditorState, value: EditorDoc | null | undefined): EditorState {
  return EditorState.create({ doc: docFromValue(value), plugins: state.plugins });
}

/**
 * A value from HTML (an article saved as HTML, Markdown run through a Markdown renderer). Text,
 * headings (h1 becomes h2, h4–h6 become h3), lists, quotes, code and links come in as editable
 * text; an element the editor cannot edit (table, image, figure, embed…) comes in as an
 * `HTML_KIND` card that keeps its markup. Browser only: it uses the page's DOMParser.
 */
export function parseHTMLValue(html: string): EditorDoc {
  const body = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body;
  const doc = PMDOMParser.fromSchema(schema).parse(body);
  return valueFromDoc(doc);
}

export { markdownSlice, replaceSelectedText, selectedText } from "./selection";
export { EditorState, Fragment, NodeSelection, Selection, TextSelection, toggleMark };
export type { EditorView, NodeType, PMNode, Transaction };
