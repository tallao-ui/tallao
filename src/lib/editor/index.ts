// tallao/editor: the block editor ships separately because it pulls in ProseMirror; install
// prosemirror-model, -state, -view, -transform, -keymap, -commands, -inputrules, -history,
// -schema-list, -dropcursor and -gapcursor. `renderHTML`, `splitBlocks` and `plainText` need none
// of them and run on a server.
export { default as BlockEditor } from "./block-editor.svelte";
export { renderHTML, splitBlocks, plainText, safeHref, escapeHTML, HTML_KIND, UNKNOWN_KIND, type RenderOptions } from "./html";

/**
 * A BlockEditor value from HTML, in the browser (it loads ProseMirror on first use). Elements
 * the editor cannot edit (a table, an image, an embed) become `HTML_KIND` cards that keep
 * their markup; give them back with `renderHTML(doc, { card })`. Markdown: run it through your
 * Markdown renderer first.
 */
export async function parseHTML(html: string): Promise<import("./types").EditorDoc> {
  const { parseHTMLValue } = await import("./setup");
  return parseHTMLValue(html);
}
export {
  emptyDoc,
  type CardAttrs,
  type CardKind,
  type CardSnippetProps,
  type EditorDoc,
  type EditorMark,
  type EditorMarkType,
  type EditorNode,
  type EditorRun,
  type LinkSuggestion,
  type SelectedText,
  type SelectionTool,
} from "./types";
