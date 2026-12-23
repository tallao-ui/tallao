/**
 * tallao/editor — the document format
 *
 * A BlockEditor's value is plain JSON, the shape ProseMirror's `Node.toJSON()` gives, so it can be
 * stored, diffed and rendered on a server without loading the editor. Block types:
 * `paragraph`, `heading` (`attrs.level` 2 or 3), `blockquote`, `bullet_list`, `ordered_list`
 * (`attrs.order`), `list_item`, `code_block`, `horizontal_rule` and `card`; inline: `text` and
 * `hard_break`; marks: `strong`, `em`, `strike`, `code` and `link` (`attrs.href`).
 *
 * A `card` is an atom the app draws: `attrs.kind` names it (a tier list, a build, a clip), and
 * `attrs.data` is whatever the app stores for it. The editor never looks inside `data`.
 */

export type EditorMarkType = "strong" | "em" | "strike" | "code" | "link";

export interface EditorMark {
  type: EditorMarkType | (string & {});
  attrs?: Record<string, unknown>;
}

export interface EditorNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: EditorNode[];
  text?: string;
  marks?: EditorMark[];
}

export interface EditorDoc {
  type: "doc";
  content: EditorNode[];
}

/** A card's attributes. */
export interface CardAttrs {
  kind: string;
  /** What the app stores for this card; `null` while nothing was chosen yet. */
  data: unknown;
  /** A stable id for the card, kept across edits and moves. */
  id: string | null;
}

/** A kind of card the app offers in the insert menu. */
export interface CardKind {
  kind: string;
  /** Its name in the insert menu and on the card's header. */
  label: string;
  /** A short line under the name in the menu. */
  description?: string;
  /** Extra words the menu's search matches (in any language). */
  keywords?: string[];
  /**
   * False: the page draws this card but the insert menu does not offer it, for a card only code
   * inserts (a template's hint, a card from a paste). Default true.
   */
  menu?: boolean;
}

/** What the `card` snippet receives to draw one card. */
export interface CardSnippetProps extends CardAttrs {
  /** The card is selected (clicked, or reached with the arrow keys). */
  selected: boolean;
  /** False when the editor is read-only. */
  editable: boolean;
  /** Replaces the card's `data` (an undoable step). */
  update: (data: unknown) => void;
  /** Removes the card (an undoable step). */
  remove: () => void;
}

/** A result of `linkSearch`: a page of the app the link can point to. */
export interface LinkSuggestion {
  label: string;
  href: string;
  description?: string;
}

/**
 * What is selected in a BlockEditor (`selection()`), for an app that rewrites it: as plain text
 * and as Markdown (`**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, `[text](href)`, a blank
 * line between paragraphs). Hand it back to `replaceSelection` with the new Markdown.
 */
export interface SelectedText {
  text: string;
  markdown: string;
  /** Where it was in the document when it was read. */
  from: number;
  to: number;
  /** How many paragraphs or headings it touches. */
  blocks: number;
}

/** A button the app adds to the selection toolbar (`selectionTools`). */
export interface SelectionTool {
  key: string;
  /** Its accessible name; also its text when it has no `icon`. */
  label: string;
  /** An SVG path in a 24×24 box, drawn like the toolbar's own icons. */
  icon?: string;
  run: (selected: SelectedText) => void;
}

/** A run of the document: text between cards, or one card. See `splitBlocks`. */
export type EditorRun = { type: "text"; content: EditorNode[] } | ({ type: "card" } & CardAttrs);

export const emptyDoc = (): EditorDoc => ({ type: "doc", content: [{ type: "paragraph" }] });
