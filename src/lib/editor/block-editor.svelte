<!--
  tallao — BlockEditor (tallao/editor)
  A writing canvas for articles, on ProseMirror: paragraphs, headings, lists, quotes, code and
  dividers, inline bold, italic, strikethrough, code and links, and cards the app draws (a tier
  list, a build, a clip) as atoms inside the text. The value is JSON (see `EditorDoc`).
  - Typing: Markdown shortcuts turn into blocks as you type (`## `, `- `, `1. `, `> `, ``` and
    `---`), and `**bold**`, `*italic*`, `~~strike~~`, `` `code` `` into marks.
  - `/` opens the insert menu at the cursor: a listbox the editable area controls with
    aria-activedescendant (arrows, Enter or Tab, Escape), with the built-in blocks and the
    app's `cards`.
  - Selecting text shows a formatting toolbar (APG toolbar: Alt+F10 reaches it from the text,
    arrows move inside it, Escape goes back). With text selected, Mod+K asks for a link; with
    none, Mod+K is left to the page (a command palette). `linkSearch` suggests pages.
  - `selectionTools` adds the app's own buttons to that toolbar (rewrite with AI, translate…):
    each gets the selection as text and Markdown, and `replaceSelection` puts the new text back
    as one undo step. `selection()` reads it at any time.
  - Hovering a block shows a handle: + inserts below, and the grip drags the block. With the
    keyboard, Alt+Shift+Up/Down moves the block the cursor is in.
  - Tab indents only inside a list; anywhere else it leaves the editor, as in any field.
  - A card whose kind the app did not list, or a block from a format the editor does not know,
    is kept intact and comes back out unchanged in the value.
  - On the server (and before the editor loads) the value is rendered as read-only HTML with
    `renderHTML`; with `name`, a hidden input submits the value as JSON in a <form>.
  ProseMirror is in optional peerDependencies: install prosemirror-model, -state, -view,
  -transform, -keymap, -commands, -inputrules, -history, -schema-list, -dropcursor and -gapcursor.

    <BlockEditor bind:value cards={[{ kind: "tier-list", label: "Tier list" }]}>
      {#snippet card(c)}<TierListCard {...c} />{/snippet}
    </BlockEditor>
-->
<script lang="ts">
  import { getAllContexts, mount, onMount, tick, unmount, type Snippet } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { anchor, type VirtualElement } from "$lib/internal/position";
  import { cn } from "$lib/utils";

  import CardView from "./card-view.svelte";
  import { renderHTML } from "./html";
  import { emptyDoc, type CardKind, type CardSnippetProps, type EditorDoc, type LinkSuggestion, type SelectedText, type SelectionTool } from "./types";

  type Setup = typeof import("./setup");
  type View = import("prosemirror-view").EditorView;
  type PMNode = import("prosemirror-model").Node;
  type BuiltIn = import("./setup").BuiltInBlock;

  interface Props {
    /** The document (bindable). */
    value?: EditorDoc;
    /** Submits the value as JSON in a <form> through a hidden input. */
    name?: string;
    readonly?: boolean;
    /** The hint in an empty line. */
    placeholder?: string;
    /** The editable area's accessible name. */
    ariaLabel?: string;
    /** The cards the insert menu offers. A card in the value whose kind is not here is kept, with a notice. */
    cards?: CardKind[];
    /** Draws a card's body: it gets the card's kind, data and id, and `update` / `remove`. */
    card?: Snippet<[CardSnippetProps]>;
    /** Which built-in blocks the insert menu offers (all by default). Markdown shortcuts still work. */
    blocks?: BuiltIn[];
    /** Suggests pages while a link is typed (articles, wiki pages…). */
    linkSearch?: (query: string) => Promise<LinkSuggestion[]> | LinkSuggestion[];
    /** The app's buttons in the selection toolbar; each is offered only on a selection of plain text. */
    selectionTools?: SelectionTool[];
    class?: string;
    onchange?: (value: EditorDoc) => void;
  }

  const L = useLabels();
  let {
    value = $bindable(emptyDoc()),
    name,
    readonly = false,
    placeholder,
    ariaLabel,
    cards = [],
    card,
    blocks,
    linkSearch,
    selectionTools = [],
    class: className = "",
    onchange,
  }: Props = $props();

  const id = $props.id();
  const listId = `${id}-insert`;

  let root: HTMLElement | undefined = $state();
  let host: HTMLElement | undefined = $state();
  let menuEl: HTMLElement | undefined = $state();
  let toolbarEl: HTMLElement | undefined = $state();
  let linkInput: HTMLInputElement | undefined = $state();

  let pm: Setup | null = null;
  let view: View | null = null;
  let ready = $state(false);
  let focused = $state(false);
  let lastJSON = "";

  /* --------------------------------------------------- what the UI shows */

  let slashActive = $state(false);
  let slashQuery = $state("");
  let slashIndex = $state(0);
  let selectionOpen = $state(false);
  /** The selection is plain text the app's tools can rewrite. */
  let selectionText = $state(false);
  let marks = $state({ strong: false, em: false, strike: false, code: false, link: false, heading: false });
  let linkMode = $state(false);
  let linkValue = $state("");
  let linkResults: LinkSuggestion[] = $state([]);
  let linkIndex = $state(-1);
  let handleTop: number | null = $state(null);
  let hoverPos: number | null = null;
  let dragging = $state(false);

  const GLYPHS: Record<string, string> = {
    text: "M5 6V5h14v1M12 5v14M9 19h6",
    heading2: "M5 5v14M12 5v14M5 12h7M16 11a2.3 2.3 0 1 1 4.2 1.3L16 19h4.5",
    heading3: "M5 5v14M12 5v14M5 12h7M16.5 9h4l-2.5 3.5a2.6 2.6 0 1 1-2 4.2",
    bullet_list: "M10 6h10M10 12h10M10 18h10M4.5 6h.01M4.5 12h.01M4.5 18h.01",
    ordered_list: "M10 6h10M10 12h10M10 18h10M4 4.5h1.5v4M3.5 14.5h3l-3 3.5h3",
    blockquote: "M6 8h4v4c0 2.5-1.5 4-4 5M14 8h4v4c0 2.5-1.5 4-4 5",
    code_block: "M4 5h16v14H4zM10 10l-2 2 2 2M14 10l2 2-2 2",
    horizontal_rule: "M4 12h16",
    card: "M4 6h16v12H4zM4 10h16",
    bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z",
    italic: "M10 5h8M6 19h8M14 5l-4 14",
    strike: "M5 12h14M16 7.5A4.5 3.5 0 0 0 8 8c0 1.5 1.2 2.5 3.5 3M8 16.5A4.5 3.5 0 0 0 16 16",
    code: "M9 8l-4 4 4 4M15 8l4 4-4 4",
    link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
    unlink: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16",
    plus: "M12 5v14M5 12h14",
    grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  };

  interface MenuItem {
    key: string;
    label: string;
    description?: string;
    glyph: string;
    group: "text" | "cards";
    run: () => void;
    words: string;
  }

  const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  const builtIns = $derived.by(() => {
    const all: { id: BuiltIn; label: string; glyph: string; hint?: string }[] = [
      { id: "paragraph", label: L.editorParagraph, glyph: "text" },
      { id: "heading2", label: L.editorHeading, glyph: "heading2", hint: "##" },
      { id: "heading3", label: L.editorSubheading, glyph: "heading3", hint: "###" },
      { id: "bullet_list", label: L.editorBulletList, glyph: "bullet_list", hint: "-" },
      { id: "ordered_list", label: L.editorOrderedList, glyph: "ordered_list", hint: "1." },
      { id: "blockquote", label: L.editorQuote, glyph: "blockquote", hint: ">" },
      { id: "code_block", label: L.editorCodeBlock, glyph: "code_block", hint: "```" },
      { id: "horizontal_rule", label: L.editorDivider, glyph: "horizontal_rule", hint: "---" },
    ];
    return blocks ? all.filter((b) => blocks.includes(b.id)) : all;
  });

  const menuItems: MenuItem[] = $derived.by(() => {
    const q = fold(slashQuery);
    const items: MenuItem[] = [
      ...builtIns.map((b) => ({
        key: `block-${b.id}`,
        label: b.label,
        description: b.hint,
        glyph: b.glyph,
        group: "text" as const,
        run: () => chooseBlock(b.id),
        words: fold(`${b.label} ${b.id}`),
      })),
      ...cards
        .filter((c) => c.menu !== false)
        .map((c) => ({
          key: `card-${c.kind}`,
          label: c.label,
          description: c.description,
          glyph: "card",
          group: "cards" as const,
          run: () => chooseCard(c.kind),
          words: fold(`${c.label} ${c.kind} ${c.description ?? ""} ${(c.keywords ?? []).join(" ")}`),
        })),
    ];
    return q ? items.filter((i) => i.words.includes(q)) : items;
  });

  const markTools = $derived([
    { key: "strong" as const, label: L.editorBold, glyph: "bold" },
    { key: "em" as const, label: L.editorItalic, glyph: "italic" },
    { key: "strike" as const, label: L.editorStrike, glyph: "strike" },
    { key: "code" as const, label: L.editorInlineCode, glyph: "code" },
  ]);

  const showMenu = $derived(ready && focused && slashActive && !readonly);
  const showToolbar = $derived(ready && !readonly && (linkMode || (selectionOpen && (focused || toolbarHasFocus()))));

  function toolbarHasFocus(): boolean {
    return !!toolbarEl && typeof document !== "undefined" && toolbarEl.contains(document.activeElement);
  }

  /* ------------------------------------------------------------- editor */

  function refresh() {
    if (!view || !pm) return;
    const state = view.state;
    const s = pm.slashKey.getState(state);
    const wasActive = slashActive;
    slashActive = !!s?.active;
    if (s?.active) {
      if (!wasActive || s.query !== slashQuery) slashIndex = 0;
      slashQuery = s.query;
    }
    const sel = state.selection;
    const inCode = sel.$from.parent.type.spec.code === true;
    selectionOpen = !sel.empty && sel instanceof pm.TextSelection && !inCode;
    selectionText = selectionOpen && selectionTools.length > 0 && pm.selectedText(state) !== null;
    const M = pm.schema.marks;
    marks = {
      strong: pm.markActive(state, M.strong),
      em: pm.markActive(state, M.em),
      strike: pm.markActive(state, M.strike),
      code: pm.markActive(state, M.code),
      link: !!pm.linkAt(state),
      heading: sel.$from.parent.type === pm.schema.nodes.heading,
    };
    if (!selectionOpen && !toolbarHasFocus()) linkMode = false;
  }

  const cardProps = new Set<Record<string, unknown>>();
  // Cards are mounted inside ProseMirror, outside this component's tree: they get the page's
  // contexts (the app's API, labels, theme) from here, or a card's getContext() would be empty.
  const contexts = getAllContexts();
  let focusCardId: string | null = null;

  function labelOf(kind: string): string | null {
    return cards.find((c) => c.kind === kind)?.label ?? null;
  }

  /** The name a card shows: a kept block from another format shows its own type. */
  function shownKind(node: PMNode): string {
    if (pm && node.attrs.kind === pm.HTML_KIND) {
      const tag = /^<([a-z][a-z0-9-]*)/i.exec(String((node.attrs.data as { html?: string } | null)?.html ?? ""))?.[1];
      if (tag) return `<${tag.toLowerCase()}>`;
    }
    if (pm && node.attrs.kind === pm.UNKNOWN_KIND) {
      const kept = (node.attrs.data as { node?: { type?: string } } | null)?.node?.type;
      if (kept) return kept;
    }
    return node.attrs.kind as string;
  }

  function cardNodeView(node: PMNode, v: View, getPos: () => number | undefined) {
    let current = node;
    const dom = document.createElement("div");
    dom.className = "ta-editor-card-node";
    dom.contentEditable = "false";
    const pos = () => getPos() ?? -1;
    const props = $state({
      kind: shownKind(node),
      label: labelOf(node.attrs.kind),
      data: node.attrs.data as unknown,
      id: node.attrs.id as string | null,
      selected: false,
      editable: !readonly,
      focusOnMount: !!node.attrs.id && node.attrs.id === focusCardId,
      render: card,
      removeLabel: L.editorRemoveCard,
      unknownText: L.editorUnknownCard,
      onremove: () => {
        const at = pos();
        if (at < 0) return;
        v.dispatch(v.state.tr.delete(at, at + current.nodeSize));
        v.focus();
      },
      onupdate: (data: unknown) => {
        const at = pos();
        if (at < 0) return;
        v.dispatch(v.state.tr.setNodeMarkup(at, undefined, { ...current.attrs, data }));
      },
      onselect: () => {
        const at = pos();
        if (at < 0 || !pm) return;
        v.dispatch(v.state.tr.setSelection(pm.NodeSelection.create(v.state.doc, at)));
        v.focus();
      },
    });
    if (props.focusOnMount) focusCardId = null;
    cardProps.add(props);
    const instance = mount(CardView, { target: dom, props, context: contexts });
    return {
      dom,
      update(next: PMNode) {
        if (next.type !== current.type) return false;
        current = next;
        props.kind = shownKind(next);
        props.label = labelOf(next.attrs.kind);
        props.data = next.attrs.data;
        props.id = next.attrs.id;
        return true;
      },
      selectNode() {
        props.selected = true;
      },
      deselectNode() {
        props.selected = false;
      },
      // Events inside the card (its picker, its buttons) belong to the card, not to the text; a
      // drag of the whole card still goes to the editor.
      stopEvent(e: Event) {
        if (e.type.startsWith("drag") || e.type === "drop") return false;
        const t = e.target as HTMLElement | null;
        return !!t?.closest?.(".ta-editor-card-body, .ta-editor-card-remove");
      },
      ignoreMutation: () => true,
      destroy() {
        cardProps.delete(props);
        void unmount(instance);
      },
    };
  }

  // Cards already drawn follow the props that describe them.
  $effect(() => {
    const render = card;
    const editable = !readonly;
    const remove = L.editorRemoveCard;
    const unknown = L.editorUnknownCard;
    const list = cards;
    for (const p of cardProps) {
      p.render = render;
      p.editable = editable;
      p.removeLabel = remove;
      p.unknownText = unknown;
      p.label = list.find((c) => c.kind === p.kind)?.label ?? null;
    }
  });

  function onSlashKey(e: KeyboardEvent): boolean {
    const n = menuItems.length;
    if (e.key === "ArrowDown") {
      if (n) slashIndex = (slashIndex + 1) % n;
      return true;
    }
    if (e.key === "ArrowUp") {
      if (n) slashIndex = (slashIndex - 1 + n) % n;
      return true;
    }
    if (e.key === "Home" && n) {
      slashIndex = 0;
      return true;
    }
    if (e.key === "End" && n) {
      slashIndex = n - 1;
      return true;
    }
    if ((e.key === "Enter" || e.key === "Tab") && n) {
      menuItems[slashIndex]?.run();
      return true;
    }
    if (e.key === "Escape") {
      if (view && pm) pm.dismissSlash(view);
      return true;
    }
    return false;
  }

  function chooseBlock(kind: BuiltIn) {
    if (!view || !pm) return;
    pm.clearSlash(view);
    pm.applyBlock(kind)(view.state, view.dispatch);
    view.focus();
  }

  function chooseCard(kind: string) {
    if (!view || !pm) return;
    pm.clearSlash(view);
    const node = pm.cardNode(kind);
    focusCardId = node.attrs.id;
    pm.insertBlock(node)(view.state, view.dispatch);
    if (focusCardId) view.focus();
  }

  /** Puts focus in the text. */
  export function focus() {
    view?.focus();
  }

  /**
   * Shows the top-level block at `index` (as in `value.content`): scrolls it to the middle of the
   * view, puts the cursor at its start (a card is selected whole) and focuses the editor. For a page
   * that knows which block the reader pointed at, as a preview of the site does. Returns the card's
   * id for a card, `null` for any other block, `undefined` when there is no block at `index`.
   */
  export function reveal(index: number): string | null | undefined {
    if (!view || !pm || !Number.isInteger(index) || index < 0 || index >= view.state.doc.childCount) return undefined;
    const { doc } = view.state;
    let at = 0;
    for (let i = 0; i < index; i++) at += doc.child(i).nodeSize;
    const node = doc.child(index);
    const isCard = node.type.name === "card";
    const selection = isCard ? pm.NodeSelection.create(doc, at) : pm.TextSelection.near(doc.resolve(at + 1));
    view.dispatch(view.state.tr.setSelection(selection).scrollIntoView());
    view.focus();
    const dom = view.nodeDOM(at);
    if (dom instanceof HTMLElement) {
      const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      dom.scrollIntoView?.({ block: "center", behavior: still ? "auto" : "smooth" });
    }
    return isCard ? ((node.attrs.id as string | null) ?? null) : null;
  }

  /**
   * What is selected, as text and as Markdown (links and inline marks kept); null when nothing is,
   * or when the selection holds a card, a code block or anything else that is not plain text.
   */
  export function selection(): SelectedText | null {
    if (!view || !pm) return null;
    return pm.selectedText(view.state);
  }

  /**
   * Puts `markdown` where `selected` was read, as one undo step: the first and last paragraphs join
   * the text around them. Returns false, and changes nothing, when that text is no longer there.
   */
  export function replaceSelection(selected: SelectedText, markdown: string): boolean {
    if (!view || !pm || readonly) return false;
    const tr = pm.replaceSelectedText(view.state, selected, markdown);
    if (!tr) return false;
    view.dispatch(tr);
    return true;
  }

  function runTool(tool: SelectionTool) {
    const selected = selection();
    if (selected) tool.run(selected);
  }

  /** Inserts a card at the cursor (replacing an empty line), as the insert menu does. */
  export function insertCard(kind: string, data: unknown = null) {
    if (!view || !pm) return;
    const node = pm.cardNode(kind, data);
    if (data === null) focusCardId = node.attrs.id;
    pm.insertBlock(node)(view.state, view.dispatch);
  }

  onMount(() => {
    let cancelled = false;
    (async () => {
      const setup = await import("./setup");
      const { EditorView } = await import("prosemirror-view");
      if (cancelled || !host) return;
      pm = setup;
      const state = setup.createState({
        value,
        placeholder: () => placeholder ?? L.editorPlaceholder,
        slash: { onKey: onSlashKey },
        onLink: () => {
          openLink();
          return true;
        },
      });
      lastJSON = JSON.stringify(value);
      view = new EditorView(host, {
        state,
        editable: () => !readonly,
        nodeViews: { card: (node, v, getPos) => cardNodeView(node, v, getPos as () => number | undefined) },
        attributes: (): Record<string, string> => {
          const attrs: Record<string, string> = {
            role: "textbox",
            "aria-multiline": "true",
            "aria-label": ariaLabel ?? L.blockEditor,
            "aria-autocomplete": "list",
            class: "ta-editor-content",
            spellcheck: "true",
          };
          // While the insert menu is open the text points at its active option.
          if (menuOpenFor !== null) {
            attrs["aria-controls"] = listId;
            attrs["aria-activedescendant"] = `${listId}-${menuOpenFor}`;
          }
          return attrs;
        },
        handleDOMEvents: {
          focus: () => {
            focused = true;
            return false;
          },
          blur: (_v, e) => {
            const to = (e as FocusEvent).relatedTarget as Node | null;
            if (to && (toolbarEl?.contains(to) || menuEl?.contains(to))) return false;
            focused = false;
            return false;
          },
          keydown: (v, e) => {
            // Mod+K with text selected asks for a link; the page (a command palette listening on
            // window) must not also see it. With nothing selected the key is left to the page.
            if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k" && !v.state.selection.empty) {
              e.preventDefault();
              e.stopPropagation();
              if (!readonly) openLink();
              return true;
            }
            if (e.key === "F10" && e.altKey && showToolbar) {
              e.preventDefault();
              firstToolbarButton()?.focus();
              return true;
            }
            return false;
          },
        },
        dispatchTransaction(tr) {
          if (!view) return;
          const next = view.state.apply(tr);
          view.updateState(next);
          if (tr.docChanged) {
            const v = setup.valueFromDoc(next.doc);
            lastJSON = JSON.stringify(v);
            value = v;
            onchange?.(v);
          }
          refresh();
        },
      });
      ready = true;
      refresh();
    })();
    return () => {
      cancelled = true;
      view?.destroy();
      view = null;
    };
  });

  // A value set from outside (another document, a reset) replaces the editor's document.
  $effect(() => {
    const json = JSON.stringify(value);
    if (!view || !pm || !ready || json === lastJSON) return;
    lastJSON = json;
    view.updateState(pm.replaceDoc(view.state, value));
    refresh();
  });

  // Read-only can change after mount.
  $effect(() => {
    void readonly;
    view?.setProps({});
  });

  // The editable area points at the insert menu's active option while the menu is open
  // (ProseMirror owns the element's attributes: they are recomputed through `attributes`).
  let menuOpenFor: number | null = null;
  $effect(() => {
    const next = showMenu && menuItems.length ? slashIndex : null;
    if (next === menuOpenFor || !view) return;
    menuOpenFor = next;
    view.setProps({});
  });

  /* ----------------------------------------------------- floating parts */

  function caretAnchor(at: () => number): VirtualElement {
    return {
      getBoundingClientRect: () => {
        const c = view!.coordsAtPos(Math.min(at(), view!.state.doc.content.size));
        return { x: c.left, y: c.top, left: c.left, top: c.top, right: c.left, bottom: c.bottom, width: 0, height: c.bottom - c.top };
      },
      contextElement: view!.dom,
    };
  }

  function selectionAnchor(): VirtualElement {
    return {
      getBoundingClientRect: () => {
        const { from, to } = view!.state.selection;
        const a = view!.coordsAtPos(from);
        const b = view!.coordsAtPos(to);
        const left = Math.min(a.left, b.left);
        const right = Math.max(a.right, b.right);
        const top = Math.min(a.top, b.top);
        const bottom = Math.max(a.bottom, b.bottom);
        return { x: left, y: top, left, top, right, bottom, width: right - left, height: bottom - top };
      },
      contextElement: view!.dom,
    };
  }

  $effect(() => {
    const el = menuEl;
    if (!showMenu || !el || !view || !pm) return;
    const s = pm.slashKey;
    return anchor(caretAnchor(() => s.getState(view!.state)?.from ?? 0), el, { placement: "bottom-start", gap: 6 });
  });

  $effect(() => {
    void slashIndex;
    if (!menuEl) return;
    menuEl.querySelector(`[id="${listId}-${slashIndex}"]`)?.scrollIntoView?.({ block: "nearest" });
  });

  $effect(() => {
    const el = toolbarEl;
    if (!showToolbar || !el || !view) return;
    return anchor(selectionAnchor(), el, { placement: "top", gap: 8 });
  });

  /* ------------------------------------------------------------ toolbar */

  function run(command: (s: import("prosemirror-state").EditorState, d?: View["dispatch"]) => boolean) {
    if (!view) return;
    command(view.state, view.dispatch);
  }

  function toggle(mark: "strong" | "em" | "strike" | "code") {
    if (!pm) return;
    run(pm.toggleMark(pm.schema.marks[mark]));
  }

  function toggleHeading() {
    if (!pm) return;
    run(pm.applyBlock(marks.heading ? "paragraph" : "heading2"));
  }

  function firstToolbarButton(): HTMLElement | null {
    return toolbarEl?.querySelector<HTMLElement>("button[data-ta-tool]") ?? null;
  }

  function toolbarKeys(e: KeyboardEvent) {
    if (linkMode) return;
    const buttons = [...(toolbarEl?.querySelectorAll<HTMLElement>("button[data-ta-tool]") ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = (i + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      buttons[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      buttons[buttons.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      view?.focus();
    }
  }

  async function openLink() {
    if (!view || !pm) return;
    linkValue = pm.linkAt(view.state) ?? "";
    linkResults = [];
    linkIndex = -1;
    linkMode = true;
    await tick();
    linkInput?.focus();
    linkInput?.select();
  }

  function closeLink(apply: boolean) {
    if (!view || !pm) return;
    if (apply) {
      const chosen = linkIndex >= 0 ? linkResults[linkIndex]?.href : linkValue.trim();
      let href = chosen ?? "";
      if (href && !/^([a-z][a-z0-9+.-]*:|\/|#|\.|\?)/i.test(href) && /^[^\s]+\.[a-z]{2,}(\/|$)/i.test(href)) {
        href = `https://${href}`;
      }
      run(pm.setLink(href));
    }
    linkMode = false;
    view.focus();
  }

  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchToken = 0;
  function searchLinks() {
    clearTimeout(searchTimer);
    linkIndex = -1;
    const q = linkValue.trim();
    if (!linkSearch || !q || /^(https?:|\/|#|mailto:)/i.test(q)) {
      linkResults = [];
      return;
    }
    const token = ++searchToken;
    searchTimer = setTimeout(async () => {
      try {
        const found = await linkSearch!(q);
        if (token === searchToken) linkResults = found.slice(0, 8);
      } catch {
        if (token === searchToken) linkResults = [];
      }
    }, 150);
  }

  function linkKeys(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      closeLink(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeLink(false);
    } else if (e.key === "ArrowDown" && linkResults.length) {
      e.preventDefault();
      linkIndex = (linkIndex + 1) % linkResults.length;
    } else if (e.key === "ArrowUp" && linkResults.length) {
      e.preventDefault();
      linkIndex = (linkIndex - 1 + linkResults.length) % linkResults.length;
    }
  }

  /* ------------------------------------------------------------- handle */

  /** The top-level block under the pointer: the element hovered, or else the line at its height. */
  function blockAt(target: EventTarget | null, clientY: number): { pos: number; dom: HTMLElement } | null {
    if (!view) return null;
    const content = view.dom;
    let el = target instanceof Node ? (target as Node) : null;
    while (el && el.parentNode !== content) el = el.parentNode;
    if (el instanceof HTMLElement) {
      try {
        const pos = view.posAtDOM(el, 0) - 1;
        const inner = view.state.doc.resolve(Math.max(0, pos));
        const at = inner.depth >= 1 ? inner.before(1) : pos;
        const dom = view.nodeDOM(at);
        if (dom instanceof HTMLElement) return { pos: at, dom };
      } catch {
        /* fall through to the coordinates */
      }
    }
    if (typeof document.elementFromPoint !== "function") return null;
    const box = content.getBoundingClientRect();
    const hit = view.posAtCoords({ left: box.left + 12, top: clientY });
    if (!hit) return null;
    const doc = view.state.doc;
    let pos: number;
    const hitPos = doc.resolve(hit.inside >= 0 ? hit.inside : hit.pos);
    if (hitPos.depth >= 1) pos = hitPos.before(1);
    else if (hitPos.nodeAfter) pos = hitPos.pos;
    else return null;
    const dom = view.nodeDOM(pos);
    return dom instanceof HTMLElement ? { pos, dom } : null;
  }

  function hover(e: MouseEvent) {
    if (!ready || readonly || dragging || !root || !view) return;
    const target = e.target as HTMLElement;
    if (target.closest(".ta-editor-handle")) return;
    const hit = blockAt(e.target, e.clientY);
    if (!hit) return;
    hoverPos = hit.pos;
    const rootTop = root.getBoundingClientRect().top;
    const r = hit.dom.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(hit.dom).lineHeight) || 24;
    const pad = parseFloat(getComputedStyle(hit.dom).paddingTop) || 0;
    handleTop = r.top - rootTop + pad + Math.min(line, r.height) / 2;
  }

  function insertBelow() {
    if (!view || !pm || hoverPos === null) return;
    const node = view.state.doc.nodeAt(hoverPos);
    if (!node) return;
    const after = hoverPos + node.nodeSize;
    const para = pm.schema.nodes.paragraph.create(null, pm.schema.text("/"));
    const tr = view.state.tr.insert(after, para);
    tr.setSelection(pm.TextSelection.create(tr.doc, after + 2));
    view.dispatch(tr.scrollIntoView());
    view.focus();
  }

  function dragStart(e: DragEvent) {
    if (!view || !pm || hoverPos === null) return;
    const sel = pm.NodeSelection.create(view.state.doc, hoverPos);
    view.dispatch(view.state.tr.setSelection(sel));
    const slice = sel.content();
    (view as unknown as { dragging: unknown }).dragging = { slice, move: true, node: sel };
    dragging = true;
    const dom = view.nodeDOM(hoverPos);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", sel.node.textContent);
      if (dom instanceof HTMLElement) e.dataTransfer.setDragImage(dom, 0, 0);
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={root}
  class={cn("ta-editor", readonly && "ta-editor--readonly", className)}
  onmousemove={hover}
  onmouseleave={() => {
    if (!dragging) handleTop = null;
  }}
>
  {#if !ready}
    <div class="ta-editor-static ta-editor-content">{@html renderHTML(value)}</div>
  {/if}
  <div class="ta-editor-host" bind:this={host}></div>

  {#if name}
    <input type="hidden" {name} value={JSON.stringify(value)} />
  {/if}

  {#if ready && !readonly && handleTop !== null}
    <div class="ta-editor-handle" style:top="{handleTop}px" aria-hidden="true">
      <button type="button" tabindex="-1" title={L.editorInsertBelow} onmousedown={(e) => e.preventDefault()} onclick={insertBelow}>
        <svg viewBox="0 0 24 24"><path d={GLYPHS.plus} /></svg>
      </button>
      <button
        type="button"
        tabindex="-1"
        class="ta-editor-grip"
        title={L.editorMoveBlock}
        draggable="true"
        ondragstart={dragStart}
        ondragend={() => (dragging = false)}
      >
        <svg viewBox="0 0 24 24"><path d={GLYPHS.grip} /></svg>
      </button>
    </div>
  {/if}

  {#if showMenu}
    <div bind:this={menuEl} class="ta-editor-menu" popover="manual">
      {#if menuItems.length}
        <div id={listId} role="listbox" aria-label={L.editorInsertMenu}>
          {#each ["text", "cards"] as group (group)}
            {@const inGroup = menuItems.map((item, i) => ({ item, i })).filter((x) => x.item.group === group)}
            {#if inGroup.length}
              <div role="group" aria-labelledby="{listId}-{group}">
                <div class="ta-editor-menu-group" id="{listId}-{group}" role="presentation">
                  {group === "text" ? L.editorGroupText : L.editorGroupCards}
                </div>
                {#each inGroup as { item, i } (item.key)}
                  <div
                    id="{listId}-{i}"
                    role="option"
                    tabindex="-1"
                    aria-selected={i === slashIndex}
                    class="ta-editor-option"
                    class:ta-editor-option--card={item.group === "cards"}
                    onmousedown={(e) => e.preventDefault()}
                    onmousemove={() => (slashIndex = i)}
                    onclick={() => item.run()}
                    onkeydown={() => {}}
                  >
                    <span class="ta-editor-option-glyph" aria-hidden="true">
                      <svg viewBox="0 0 24 24"><path d={GLYPHS[item.glyph]} /></svg>
                    </span>
                    <span class="ta-editor-option-text">
                      <span>{item.label}</span>
                      {#if item.description}<span class="ta-editor-option-desc">{item.description}</span>{/if}
                    </span>
                  </div>
                {/each}
              </div>
            {/if}
          {/each}
        </div>
      {:else}
        <p class="ta-editor-menu-empty" role="status">{L.noResults}</p>
      {/if}
    </div>
  {/if}

  {#if showToolbar}
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div
      bind:this={toolbarEl}
      class="ta-editor-toolbar"
      popover="manual"
      role="toolbar"
      aria-label={L.editorFormatting}
      onkeydown={toolbarKeys}
      onfocusout={(e) => {
        const to = e.relatedTarget as Node | null;
        if (to && (toolbarEl?.contains(to) || view?.dom.contains(to))) return;
        linkMode = false;
      }}
    >
      {#if linkMode}
        <div class="ta-editor-link">
          <input
            bind:this={linkInput}
            bind:value={linkValue}
            class="ta-editor-link-input"
            type="text"
            inputmode="url"
            aria-label={L.editorLink}
            placeholder={L.editorLinkPlaceholder}
            role="combobox"
            aria-expanded={linkResults.length > 0}
            aria-controls="{id}-links"
            aria-autocomplete="list"
            aria-activedescendant={linkIndex >= 0 ? `${id}-link-${linkIndex}` : undefined}
            oninput={searchLinks}
            onkeydown={linkKeys}
          />
          {#if marks.link}
            <button type="button" class="ta-editor-tool" aria-label={L.editorRemoveLink} title={L.editorRemoveLink} onmousedown={(e) => e.preventDefault()} onclick={() => { linkValue = ""; linkIndex = -1; closeLink(true); }}>
              <svg viewBox="0 0 24 24"><path d={GLYPHS.unlink} /></svg>
            </button>
          {/if}
          {#if linkResults.length}
            <ul id="{id}-links" role="listbox" aria-label={L.editorLink} class="ta-editor-link-results">
              {#each linkResults as r, i (r.href)}
                <li
                  id="{id}-link-{i}"
                  role="option"
                  aria-selected={i === linkIndex}
                  class="ta-editor-option"
                  onmousedown={(e) => e.preventDefault()}
                  onclick={() => {
                    linkIndex = i;
                    closeLink(true);
                  }}
                  onkeydown={() => {}}
                >
                  <span class="ta-editor-option-text">
                    <span>{r.label}</span>
                    <span class="ta-editor-option-desc">{r.description ?? r.href}</span>
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {:else}
        {#each markTools as tool, i (tool.key)}
          <button
            type="button"
            data-ta-tool
            class="ta-editor-tool"
            tabindex={i === 0 ? 0 : -1}
            aria-label={tool.label}
            title={tool.label}
            aria-pressed={marks[tool.key]}
            onmousedown={(e) => e.preventDefault()}
            onclick={() => toggle(tool.key)}
          >
            <svg viewBox="0 0 24 24"><path d={GLYPHS[tool.glyph]} /></svg>
          </button>
        {/each}
        <span class="ta-editor-tool-sep" role="separator"></span>
        <button
          type="button"
          data-ta-tool
          class="ta-editor-tool"
          tabindex="-1"
          aria-label={L.editorHeading}
          title={L.editorHeading}
          aria-pressed={marks.heading}
          onmousedown={(e) => e.preventDefault()}
          onclick={toggleHeading}
        >
          <svg viewBox="0 0 24 24"><path d={GLYPHS.heading2} /></svg>
        </button>
        <button
          type="button"
          data-ta-tool
          class="ta-editor-tool"
          tabindex="-1"
          aria-label={L.editorLink}
          title={L.editorLink}
          aria-pressed={marks.link}
          onmousedown={(e) => e.preventDefault()}
          onclick={openLink}
        >
          <svg viewBox="0 0 24 24"><path d={GLYPHS.link} /></svg>
        </button>
        {#if selectionText}
          <span class="ta-editor-tool-sep" role="separator"></span>
          {#each selectionTools as tool (tool.key)}
            <button
              type="button"
              data-ta-tool
              class={cn("ta-editor-tool", !tool.icon && "ta-editor-tool-text")}
              tabindex="-1"
              aria-label={tool.label}
              title={tool.label}
              onmousedown={(e) => e.preventDefault()}
              onclick={() => runTool(tool)}
            >
              {#if tool.icon}<svg viewBox="0 0 24 24"><path d={tool.icon} /></svg>{:else}{tool.label}{/if}
            </button>
          {/each}
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .ta-editor {
    position: relative;
    color: rgb(var(--ta-text));
    font-family: var(--ta-font-sans);
  }

  /* The text: a comfortable reading measure, the app sets the width around it. */
  .ta-editor :global(.ta-editor-content) {
    outline: none;
    font-size: 1.0625rem;
    line-height: 1.7;
    caret-color: rgb(var(--ta-accent));
    white-space: pre-wrap;
    word-wrap: break-word;
    min-height: 6rem;
  }
  .ta-editor :global(.ta-editor-content > *) { margin: 0 0 1rem; }
  .ta-editor :global(.ta-editor-content h2) { font-size: 1.625rem; line-height: 1.25; font-weight: var(--ta-weight-bold, 700); margin-top: 2rem; }
  .ta-editor :global(.ta-editor-content h3) { font-size: 1.3125rem; line-height: 1.3; font-weight: var(--ta-weight-bold, 700); margin-top: 1.5rem; }
  .ta-editor :global(.ta-editor-content blockquote) {
    border-left: 3px solid rgb(var(--ta-accent));
    padding-left: 1rem;
    color: rgb(var(--ta-text-dim));
  }
  .ta-editor :global(.ta-editor-content ul),
  .ta-editor :global(.ta-editor-content ol) { padding-left: 1.5rem; }
  .ta-editor :global(.ta-editor-content li > p) { margin: 0 0 0.25rem; }
  .ta-editor :global(.ta-editor-content a) { color: rgb(var(--ta-accent-hover)); text-decoration: underline; text-underline-offset: 3px; }
  .ta-editor :global(.ta-editor-content code) {
    font-family: var(--ta-font-mono);
    font-size: 0.9em;
    padding: 0.1em 0.35em;
    border-radius: var(--ta-radius-sm, 6px);
    background: rgb(var(--ta-elevated));
  }
  .ta-editor :global(.ta-editor-content pre) {
    padding: 0.75rem 1rem;
    border-radius: var(--ta-radius);
    background: rgb(var(--ta-surface));
    border: 1px solid rgb(var(--ta-border));
    overflow-x: auto;
  }
  .ta-editor :global(.ta-editor-content pre code) { padding: 0; background: none; font-size: 0.875rem; }
  .ta-editor :global(.ta-editor-content hr) { border: 0; height: 1px; background: rgb(var(--ta-border)); margin: 2rem 0; }
  .ta-editor :global(.ta-editor-content hr.ProseMirror-selectednode) { box-shadow: 0 0 0 2px rgb(var(--ta-accent)); }
  .ta-editor :global(.ta-editor-empty::before) {
    content: attr(data-placeholder);
    position: absolute;
    color: rgb(var(--ta-text-dim));
    pointer-events: none;
  }
  .ta-editor :global(.ProseMirror-gapcursor) { display: none; pointer-events: none; position: absolute; }
  .ta-editor :global(.ProseMirror-gapcursor::after) {
    content: "";
    display: block;
    position: absolute;
    top: -2px;
    width: 20px;
    border-top: 1px solid rgb(var(--ta-text));
  }
  .ta-editor :global(.ProseMirror-focused .ProseMirror-gapcursor) { display: block; }
  .ta-editor :global(.ProseMirror-hideselection *::selection) { background: transparent; }
  .ta-editor :global(.ta-editor-card-node) { margin: 0 0 1rem; white-space: normal; }
  /* What the editor keeps without knowing it: visible, marked, not editable as such. */
  .ta-editor :global(.ta-editor-kept-mark) {
    text-decoration: underline dotted rgb(var(--ta-warning));
    text-underline-offset: 3px;
  }
  .ta-editor :global(.ta-editor-kept-inline) {
    padding: 0 0.25em;
    border-radius: var(--ta-radius-sm, 6px);
    border: 1px dashed rgb(var(--ta-warning) / 0.7);
    background: rgb(var(--ta-warning) / 0.1);
    white-space: nowrap;
  }
  .ta-editor :global(.ta-editor-kept-inline.ProseMirror-selectednode) { outline: 2px solid rgb(var(--ta-accent)); }

  .ta-editor-static { opacity: 0.92; }

  /* The block handle, in the margin to the left of the text. */
  .ta-editor-handle {
    position: absolute;
    left: -3.75rem;
    display: flex;
    gap: 0.125rem;
    transform: translateY(-50%);
  }
  .ta-editor-handle button {
    display: grid;
    place-items: center;
    width: 1.625rem;
    height: 1.75rem;
    border: 0;
    border-radius: var(--ta-radius-sm, 6px);
    background: transparent;
    color: rgb(var(--ta-text-dim));
    cursor: pointer;
  }
  .ta-editor-handle .ta-editor-grip { cursor: grab; }
  .ta-editor-handle button:hover { background: rgb(var(--ta-elevated)); color: rgb(var(--ta-text)); }
  .ta-editor-handle svg,
  .ta-editor-option-glyph svg,
  .ta-editor-tool svg {
    width: 1.125rem;
    height: 1.125rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .ta-editor-grip svg { stroke-width: 3; }

  /* Floating parts: the insert menu and the toolbar. */
  .ta-editor-menu,
  .ta-editor-toolbar {
    position: fixed;
    inset: auto;
    margin: 0;
    z-index: 50;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 1));
    -webkit-backdrop-filter: blur(var(--ta-float-blur, 0px));
    backdrop-filter: blur(var(--ta-float-blur, 0px));
    border: 1px solid rgb(var(--ta-float-edge, var(--ta-border)) / var(--ta-float-edge-alpha, 1));
    border-radius: var(--ta-radius);
    box-shadow: var(--ta-float-ring, 0 0 #0000), 0 12px 32px -8px rgb(0 0 0 / 0.45);
    font: inherit;
    font-size: 0.875rem;
    transform-origin: var(--ta-anchor-origin, center);
    transition:
      opacity var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out),
      transform var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out),
      display var(--ta-duration-exit, 150ms) allow-discrete,
      overlay var(--ta-duration-exit, 150ms) allow-discrete;
  }
  .ta-editor-menu:not(:popover-open),
  .ta-editor-toolbar:not(:popover-open) {
    opacity: 0;
    transform: scale(var(--ta-motion-scale, 0.96));
  }
  @starting-style {
    .ta-editor-menu:popover-open,
    .ta-editor-toolbar:popover-open { opacity: 0; transform: scale(var(--ta-motion-scale, 0.96)); }
  }

  .ta-editor-menu {
    width: min(20rem, calc(100vw - 1rem));
    max-height: min(22rem, var(--ta-available-height, calc(100dvh - 2rem)));
    overflow-y: auto;
    padding: 0.25rem;
  }
  .ta-editor-menu-group {
    padding: 0.5rem 0.5rem 0.25rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: rgb(var(--ta-text-dim));
  }
  .ta-editor-menu-empty { margin: 0; padding: 0.75rem; color: rgb(var(--ta-text-dim)); }
  .ta-editor-option {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.375rem 0.5rem;
    border-radius: var(--ta-radius-sm, 6px);
    cursor: pointer;
    list-style: none;
  }
  .ta-editor-option[aria-selected="true"] { background: rgb(var(--ta-accent) / 0.16); }
  .ta-editor-option-glyph {
    display: grid;
    place-items: center;
    flex: none;
    width: 2rem;
    height: 2rem;
    border-radius: var(--ta-radius-sm, 6px);
    border: 1px solid rgb(var(--ta-border));
    background: rgb(var(--ta-bg));
    color: rgb(var(--ta-text-dim));
  }
  .ta-editor-option--card .ta-editor-option-glyph { color: rgb(var(--ta-accent-hover)); }
  .ta-editor-option-text { display: grid; line-height: 1.3; min-width: 0; }
  .ta-editor-option-desc { color: rgb(var(--ta-text-dim)); font-size: 0.8125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .ta-editor-toolbar { display: flex; align-items: center; gap: 0.125rem; padding: 0.25rem; }
  .ta-editor-tool {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: var(--ta-radius-sm, 6px);
    background: transparent;
    color: rgb(var(--ta-text));
    cursor: pointer;
  }
  .ta-editor-tool:hover { background: rgb(var(--ta-elevated)); }
  .ta-editor-tool[aria-pressed="true"] { background: rgb(var(--ta-accent) / 0.18); color: rgb(var(--ta-accent-hover)); }
  .ta-editor-tool:focus-visible { outline: 2px solid rgb(var(--ta-accent)); outline-offset: 1px; }
  .ta-editor-tool-text { width: auto; padding: 0 0.5rem; font: inherit; font-size: 0.8125rem; font-weight: 500; white-space: nowrap; }
  .ta-editor-tool-sep { width: 1px; height: 1.25rem; margin: 0 0.25rem; background: rgb(var(--ta-border)); }

  .ta-editor-link { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem; width: min(20rem, calc(100vw - 2rem)); }
  .ta-editor-link-input {
    flex: 1;
    min-width: 0;
    height: 2rem;
    padding: 0 0.5rem;
    border: 0;
    background: transparent;
    color: rgb(var(--ta-text));
    font: inherit;
    outline: none;
  }
  /* Suggestions grow the toolbar downwards (a popover clips what overflows it). */
  .ta-editor-link-results {
    flex-basis: 100%;
    margin: 0;
    padding: 0.25rem 0 0;
    border-top: 1px solid rgb(var(--ta-border));
  }

  @media (pointer: coarse) {
    .ta-editor :global(.ta-editor-content) { font-size: 1rem; }
    .ta-editor-handle { display: none; }
    .ta-editor-handle button,
    .ta-editor-tool { min-width: 2.75rem; min-height: 2.75rem; }
    .ta-editor-option { min-height: 2.75rem; }
    .ta-editor-link-input { min-height: 2.75rem; font-size: 1rem; }
  }
  @media (max-width: 640px) {
    .ta-editor-handle { display: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ta-editor-menu:not(:popover-open),
    .ta-editor-toolbar:not(:popover-open) { transform: none; }
    @starting-style {
      .ta-editor-menu:popover-open,
      .ta-editor-toolbar:popover-open { transform: none; }
    }
  }
</style>
