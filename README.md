<p align="center">
  <img src="assets/readme/hero.svg" width="100%" alt="tallao: a Svelte 5 UI kit for generative interfaces. Plain CSS on tokens, keyboard and screen reader ready, SSR-ready. Install with pnpm add tallao. Components by family: actions and feedback (Button, Badge, Spinner, Alert, Progress, Skeleton, Toaster, CopyButton, Stat, Icon, Avatar), forms (Input, Textarea, Select, Checkbox, Label, Field, SearchInput, NumberInput, Slider, Switch, Toggle, ToggleGroup, RadioGroup, Rating, InputOTP, Combobox, KeyValueEditor, TagInput, FileUpload, Calendar, DatePicker, SchemaForm, CodeEditor), overlays and menus (Dialog, Sheet, ConfirmDialog, Popover, Tooltip, DropdownMenu, ContextMenu, Command), navigation and layout (Card, Tabs, Accordion, Breadcrumb, Pagination, Sidebar, TreeView, NavMenu, MegaMenu, BottomNav, SplitPane, Carousel, ThemeScope), data (Table, DataTable, BarChart, LineChart, MonthView, CompareSlider, SelectionBar, DragBoard, GameMap) and generative UI (PromptInput, ToolCallCard, ChatMessage, Steps, SuggestionChips, CodeBlock, Sources, UsageMeter).">
</p>

<p align="center">
  <a href="https://github.com/tallao-ui/tallao/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/tallao-ui/tallao/ci.yml?branch=main&label=CI"></a>
  <img alt="Version 0.8.5" src="https://img.shields.io/badge/version-0.8.5-orange">
  <img alt="Svelte 5.29 or later" src="https://img.shields.io/badge/svelte-%E2%89%A55.29-ff3e00">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

# tallao ⛏️

**The Svelte 5 UI kit for AI and agent interfaces.** More than 160 components for the screens
an agent works in (prompt input, chat thread, thinking, tool calls, tasks, approvals, sources,
usage) and for the pages every app needs around them (data tables, filters, forms, dialogs,
menus, charts, calendars). Plain CSS on `--ta-*` tokens, accessible by keyboard and screen
reader, server-rendered by SvelteKit. MIT licensed.

It was extracted from the Kitsuden admin and decoupled from Tailwind, stores and APIs, so it
fits any Svelte 5 or SvelteKit app.

**Docs:** every component live, with the code that makes it, its props and how it works with a
keyboard and a screen reader: <https://tallao-ui.github.io/tallao/docs/>. They are read from the
component sources, so they do not drift.

## Why tallao

- **Made for generative UI.** An agent run needs more than a chat bubble. `PromptInput`,
  `ChatThread`, `Thinking`, `StreamingText`, `ToolCallCard`, `TaskList`, `Steps`,
  `ApprovalCard`, `Terminal` and `EventFeed` cover each part of it. They sit next to the admin
  pieces (`AppShell`, `DataTable`, `FilterBar`, `DiffView`, `SaveBar`) and the charts
  (`BarChart`, `LineChart`, `SankeyChart`, `Heatmap`, `KpiCard`), so one kit builds the whole app.
- **No Tailwind, no CSS-in-JS.** Two CSS files and `--ta-*` custom properties. You re-theme the
  kit by setting variables. It also works inside a Shadow DOM through `ThemeScope`.
- **Accessible by default.** Components follow the WAI-ARIA Authoring Practices: keyboard
  patterns, focus management and live regions. The tests check them with axe, and under a coarse
  pointer the touch targets are 44px.
- **SSR first.** The tests render the components with `svelte/server`, and ids stay stable between
  server and client. With `name`, a form control submits to a SvelteKit form action without
  JavaScript.
- **Ready for coding agents.** The `npx tallao` CLI answers in JSON. An MCP server
  (`npx tallao mcp`) and `llms.txt` describe every component. `npx tallao init` writes the kit's
  rules into `AGENTS.md`, `CLAUDE.md`, Cursor or Gemini files, so Claude Code, Cursor and other
  agents build with the kit instead of guessing.
- **Install it or copy it.** Install from npm, or copy a component's source into your app, as
  with shadcn/ui (`npx tallao swizzle Button`).

| Family | Components | Examples |
|---|---|---|
| Generative UI | 23 | PromptInput, ChatThread, Thinking, ToolCallCard, TaskList, ApprovalCard, Terminal |
| Forms | 33 | Field, Combobox, DatePicker, DateRangePicker, TagInput, InputOTP, FileUpload, SchemaForm |
| Charts and BI | 27 | BarChart, LineChart, DonutChart, SankeyChart, Heatmap, Sparkline, Gauge, KpiCard |
| Navigation and layout | 21 | Tabs, DocumentTabs, Sidebar, TreeView, NavMenu, SplitPane, Carousel |
| Effects and interaction | 23 | ParticleField, TiltCard, Confetti, DynamicIsland, HubDiagram |
| Admin pages | 12 | AppShell, PageHeader, FilterBar, SavedViews, EmptyState, SaveBar, DiffView |
| Actions and feedback | 11 | Button, Badge, Alert, Progress, Skeleton, Toaster, Avatar |
| Data | 9 | Table, DataTable, MonthView, DragBoard, SortableList |
| Storefront | 5 | ProductCard, Price, SwatchPicker, MediaGallery, CartLine |
| Overlays and menus | 8 | Dialog, Sheet, Popover, Tooltip, DropdownMenu, Command (⌘K) |

## Install and first use

From npm:

```bash
pnpm add tallao        # or: npm install tallao
```

The `main` branch, before a release, installs from GitHub with `pnpm add github:tallao-ui/tallao`
(it builds `dist/` on install through `prepare`).

```svelte
<script>
  import "tallao/tokens.css";
  import "tallao/base.css";
  import { Button, Dialog, DropdownMenu, MenuItem } from "tallao";
</script>
```

Re-theme the kit by setting `--ta-*` variables at document level (see `tokens.css`). Five of
them are optional and only adjust the type voice: `--ta-weight-strong` and `--ta-weight-bold`
(the 600 and the 700/800 weights), `--ta-label-case` and `--ta-label-tracking` (small labels in
capitals) and `--ta-text-xs` (the smallest text). Unset, every component keeps its own look.

The map lives apart because it pulls in Leaflet: `import { GameMap } from "tallao/map"`
(install `leaflet` and `sveaflet`). So does the code editor, because of CodeMirror:
`import { CodeEditor } from "tallao/code"` (install `@codemirror/state`, `view`,
`commands`, `language`, `@lezer/highlight` and the `lang-*` package for each language).
The block editor too, because of ProseMirror: `import { BlockEditor } from "tallao/editor"`
(install `prosemirror-model`, `state`, `view`, `transform`, `keymap`, `commands`,
`inputrules`, `history`, `schema-list`, `dropcursor` and `gapcursor`). Its `renderHTML`
needs none of them, so a server can turn the stored document into HTML.

You can also **copy** a component into your project, as with shadcn: copy
`src/lib/components/<component>.svelte`, the components it imports, `src/lib/internal/`,
`src/lib/utils.ts` and the two CSS files.

Requires Svelte 5.29 or later.

## Components

| Component | What it is |
|---|---|
| Button | 8 variants (including `soft`, tinted with the accent, `danger-ghost`, the quiet destructive action: red text, no fill, and `aurora`, the page's one main action in a turning accent border) × 4 sizes, `loading`, `href`; passes any attribute and attachment to the element |
| Badge | 9 variants (including `accent` and `accent-2`, the second accent) × 2 sizes; `tone="solid"` fills with the colour and uses contrasting text ("LIVE" over an image); `dot` adds a leading status dot in the variant's colour and `pulse` makes it pulse (live, running; still under reduced motion); passes any attribute to the `<span>` |
| Spinner | a standalone loading indicator: `role="status"` with hidden text (`label`, by default the kit's "Loading" text), `size` sm / md / lg or in pixels, text colour; with reduced motion it pulses instead of spinning |
| PasswordInput | a password or secret-key field with a show / hide button (`aria-pressed`); password managers, paste and `name` keep working; `revealed` is bindable |
| Input · Textarea · Select · Checkbox | native controls styled with the kit's tokens (for a number bound as `number \| null`, use NumberInput) |
| Label | a standalone `<label>`: `for`, `required` (a visible "*" plus a hidden "Required" for screen readers), `disabled` styling; passes any attribute |
| Field | label + control + error, required marker; `hint` adds a description under the control; the control is named by the label text alone, never by a button beside it |
| Card | container + header / title (`level`) / content / footer; `tone` lights its leading edge (accent, live, success, warning, danger) |
| Table | scrolling container + header / body / row / head / cell (`colspan`); `density="compact"` (less padding and smaller text, headers without uppercase) and `stickyFirstColumn` (first column fixed while scrolling, background from `--ta-table-sticky-bg`) for matrices with many columns; every part passes any attribute to its element |
| DocumentTabs | editor-style tabs for open documents or conversations: a close button beside each tab (a sibling, never nested), an add button, Delete / middle click close, `busy` and `dirty` marks said in words, scrolls sideways, long names cut with the full text in `title`; the parent decides what closing means |
| Tabs | accessible tablist: arrows, Home and End, counter, stable ids in SSR; `panels={false}` renders only the tablist, with `controls` (and `tabId`) per tab pointing at the panels the page renders |
| Alert | 4 variants, title, close |
| Stat | figure + label |
| SearchInput | search field with a magnifier and a clear button (Escape clears too); always has an accessible name |
| Slider | a value between two bounds on a native `<input type="range">`: label with the value, `valueText` for screen readers, marks under the track |
| Toggle · ToggleGroup | pressable buttons (`aria-pressed`): a single one, or a named group with single or multiple selection and `name` for forms; as pills, segmented or frameless (`variant="bare"`, for icon-only facets: a ring when pressed and the others dimmed), tinted or solid when pressed; each option with its own `ariaLabel`, `title`, `color` (`--ta-toggle-accent`), `class` and `style` |
| NumberInput | a real number (`bind:value` is `number \| null`, null when empty), with optional − / + buttons that respect `min`, `max` and `step`; clamps to the bounds on blur |
| InputOTP | a one-time code field: `length` slots over one real `<input>` (`autocomplete="one-time-code"`, so SMS autofill and pasting fill it at once), digits or alphanumeric, `groupSize` separator, `oncomplete`, `invalid`, `name` for forms; a screen reader hears one named field and "Digit 2 of 6" |
| Rating | star rating on native radios: named group, arrows, `name` for forms; `readonly` to display a score |
| Carousel | a row of cards with scroll-snap (APG "carousel" pattern): Previous / Next disabled at the ends, ← → Home End with the focus inside, "3 of 8" on each slide; `autoplay` that pauses on hover, on focus, in a hidden tab or with reduced motion, with a button to stop it |
| CompareSlider | before / after with a draggable divider: `role="slider"` with arrows, PageUp/PageDown and Home/End, pointer capture on the box, images that cannot be dragged; `bind:value` 0–100 |
| ImageCropper | crops an image to a square (or any `aspect`) and exports it at `outputSize` px as PNG, WebP or JPEG: drag (pointer capture) and the wheel move and zoom it inside a fixed frame it always covers; the frame is focusable (arrows pan, Shift for bigger steps, `+` / `-` zoom, `0` resets), with a zoom Slider and a Reset button below; `bind:zoom` 1–8, `round` for a circular preview mask, a checkerboard behind transparency; `bind:this` then `await cropper.crop()` resolves `{ blob, dataUrl, width, height }` |
| Switch | a switch (`role="switch"`) for settings that apply immediately |
| RadioGroup | native radios in a `<fieldset>` with its `<legend>`; a description per option |
| Dialog | native `<dialog>` with `showModal()`: contained focus, Escape closes only the top one, locked scroll, focus restored; centred or attached to an edge |
| Sheet | a modal side panel (a Dialog attached to an edge) |
| ConfirmDialog | built on Dialog; async `onConfirm`, stays open if it fails |
| Toaster · `toast()` | short-lived notifications in an `aria-live` region; the countdown pauses on hover or focus; optional action |
| Command | a command palette (Ctrl+K / ⌘K) with groups, keywords and shortcuts; or a search box with results from the page (`filter={false}`, `bind:query`, `loading`), results that are links (`href`) with `description` and `badge`, the snippets `empty`, `leading` and `trailing`, and `inline` (no dialog, inside the page's own overlay) |
| ContextMenu | a right-click menu (or the Menu key / Shift+F10) built from the DropdownMenu parts |
| Accordion | collapsible sections on native `<details>`; `single` makes them exclusive |
| Progress | a bar with a value, or indeterminate |
| Skeleton | a loading placeholder (rectangle, circle or text lines) |
| Avatar | a photo with fallback initials (`initials={1}` for one letter), a stable colour per name (white initials at 4.5:1 on every hue), a badge; an explicit `aria-label` replaces the name and other attributes go to the root |
| SelectionBar | "select all" (with a partial state) and bulk actions that appear when something is selected |
| KeyValueEditor | an editable list of key → value pairs; free keys or keys from a list, text or number values |
| TagInput | a list of short values typed one after another (ids, emails, tags) as removable chips: Enter or the separator adds, a pasted list is split, Backspace takes the last one back; `pattern` (with `patternMessage`), `maxItems` and no repeats are checked before adding, and the reason shows under the field; with `name` each value is submitted |
| CopyButton | copies a text to the clipboard and announces it |
| DragBoard · DropZone · DragItem | drag between zones with the mouse **and the keyboard** (Space picks up, arrows move, Space drops, Escape cancels), with screen-reader announcements |
| ChatMessage | a message in a conversation (user, assistant or system), with a "typing" state |
| DataTable | a data table: sorting by column (`aria-sort`), pagination, selection with "select all", loading; an optional filter row (per column `filter`: `"text"` ignoring case and accents, `"select"`, `"range"` or your own snippet; AND together, back to page 1 on change, `bind:filters`, "Clear filters"); in the browser or against the API (`manual`, which hands over the filters with `onFiltersChange`); for an admin list: `rowHref` (the first cell is a real link), a pinned `rowActions` column, `density` and `visibleColumns` (bindable) with a toolbar toggle and a column menu, skeleton rows while `loading`, and `empty` / `errorState` snippets that default to EmptyState (`error`, `onRetry`) |
| AppShell | the frame of an application: a `sidebar` column, a top bar (`breadcrumb`, `command`, `user` and `topbar` snippets) and the page; below `breakpoint` the sidebar moves into a modal sheet behind a menu button (CSS media query, so it renders right on the server); `<header>` / `<main>` and a skip link unless `landmarks={false}` |
| PageHeader | the top of every page at one height: `breadcrumb`, title as a heading (`level`), `status` badge, `meta` line, description, right-aligned `actions` that drop under the title when the header is narrow, and `tabs` on its bottom rule |
| FilterBar · FilterChip | the filters of a list from a declaration (`select`, `boolean`, `date`, `text`): a search field, a chip per filter that opens a menu, a text field or a calendar, an "Add filter" menu for hidden filters, "Clear all", and the count announced politely; `bind:value` is a plain object (`filtersToQuery` / `filtersFromQuery` for the URL) |
| SavedViews | a menu of named views (`{ name, query }`): choose one, save the current query, rename or delete the active one; storage is the caller's, every change is an event |
| EmptyState | "nothing yet" (icon, title, text, primary action), `variant="no-results"` (Clear filters, a polite status) and `variant="error"` (message and Retry, an alert); what DataTable shows by default |
| SaveBar | a form's sticky footer: the state in words and a shape ("Unsaved changes", "Saving…", an error) in a polite live region, Cancel, secondary submit actions and Save; submits a `<form>` without JavaScript and never covers the last field |
| CodeDiff · diffLines | a line diff of two code texts, unified or split (two columns aligned row by row, unified on a narrow container): `+A −R` counts in text, a sign and a hidden word on every changed line, the changed characters in `<ins>` / `<del>`, long unchanged runs folded into a button (`context`, `aria-expanded`), `normalize` to ignore trailing spaces, an `actions` snippet; `diffLines` is the pure Myers diff behind it |
| DiffView | before and after of a record as a list of field changes: added / removed / changed by sign, word and `<ins>` / `<del>`, text that wraps, indented JSON, long values folded; `compact` for one line per change; `redacted` for a secret that changed, its values hidden |
| DescriptionList | a record's label / value pairs as a `<dl>`: copyable values, links, monospace, your own `value` snippet; side by side or stacked by its own width, or in `columns` |
| SyncStatus | the status line of a data view: "Synced 12 s ago" (ticking), Syncing, an error in words, a Live badge and a Refresh button with its key |
| ShortcutList | a view's keys and what each does, as a description list of Kbd, with optional groups |
| Kbd | a keyboard shortcut hint (`<kbd>` per key); `Mod` is ⌘ on Apple devices and Ctrl elsewhere, with the key names for screen readers |
| Pagination | Previous / numbers with "…" / Next, `aria-current="page"` |
| Calendar · DatePicker | pick a day with the keyboard (APG pattern), ISO dates, `min`/`max`, localized names; the DatePicker can also be typed into |
| DateRangePicker | two dates typed (ISO) or picked: quick ranges ("Last 7 days") and a Calendar per end in a non-modal panel; the fields are real inputs submitted as `<name>_start` / `<name>_end`, so a form filters without JavaScript; `inline` shows only the panel (FilterChip uses it for a `date` filter with `range`) |
| MonthView | a month to look at (agenda, events): the `day` snippet with what goes in each day (`date`, `day`, `weekday`, `today`, `outside`), ‹ › and PageUp/PageDown (Shift: year) to change month, `bind:month`, today with `aria-current="date"`; unlike Calendar, a day's content can hold links and buttons |
| FileUpload | choose, drop or paste (`paste`) files on a real `<input type="file">`; `accept`, `maxSize`, `maxFiles`, with the reason for each rejection; image thumbnails with `previews` |
| Breadcrumb | a navigation trail in `<nav>` + `<ol>`; the last item is `aria-current="page"` |
| Icon | the kit's own icons by name (`check`, `search`, `bot`…) or your own drawing; decorative unless it has a `label` |
| Sidebar | side navigation with groups, badges and expandable branches; marks the current page and opens its branch; collapses to icons with a Tooltip per item; your own icons (`icon` snippet), tinted and pulsing badges, `persistKey` to remember the collapsed state, a `footer(collapsed)` for the current user |
| TreeView | a hierarchy to move through and pick from (APG tree view): arrows open, close and move, Home/End, `*` opens the siblings, type-ahead; one tab stop; `selected` and `expanded` are bindable; badges, descriptions, disabled nodes, or your own `node` snippet |
| SortableList | rows you put in another order: drag by the handle, or press the handle and move with the arrows or the Move up / Move down buttons (touch); Escape puts it back; every step announced; it calls `onReorder(from, to)` and your data moves; `variant="bare"` for rows that are their own card (FlowNode) |
| NavMenu | a disclosure menu for a site header: a trigger opens a panel of grouped links (icon, label, one-line description, badge, "coming soon" entries) in 1–3 columns; native `<details>`, so it works with no JavaScript; with JavaScript, Escape and a click outside close it and the panel stays inside the viewport |
| MegaMenu | a wide header menu: a featured tile (art, title, one line and a call to action) next to columns of grouped links with an icon, label and one-line description, and an optional footer link; same contract as NavMenu (native `<details>`, works with no JavaScript, opens on click or tap, never on hover), a list of links rather than an ARIA `menu` |
| BottomNav | a mobile tab bar fixed to the bottom, above the safe area: up to 5 links with icon and visible label, the current one marked, badges, an optional raised central `action`; `hideAbove` keeps desktop untouched; works with no JavaScript |
| CategoryNav | the categories of a catalogue, one open at a time: a vertical rail of links with icon and count (`3/7`, `lit` in the accent) that becomes a row of chips scrolling sideways at `chipsBelow` px, keeping the open chip in view; `aria-current="page"`, 44px targets, works with no JavaScript |
| SplitPane | two panes with an accessible separator (APG "window splitter" pattern): arrows, Home/End, Enter collapses |
| BarChart · LineChart | bar and line charts with the kit's series colours: a legend with two or more series, a tooltip on hover **or when stepping through with the keyboard**, a table with all the data, a labelled empty state. BarChart: grouped or `stacked`, columns or `orientation="horizontal"`, negative values below zero (money in and out). LineChart: `area`, `stacked` areas, `domain` for a scale that does not start at zero, `compare` for a dashed previous period. `hideTitle` inside a ChartCard |
| DonutChart | parts of a whole as a ring, or a pie with `innerRadius={0}`: the total in the centre, a legend with every label, value and percentage in text, the slices past `maxSlices` grouped into "Other" |
| ScatterChart | two measures against each other, one point per item; a colour **and a shape** per `group`, reference lines (`xRef`, `yRef`), optional point labels, arrows step through the points, a table with all the data |
| Heatmap | a matrix shaded by value, as a real `<table>` with row and column headers and the value printed in every cell; scrolls sideways in a focusable region with the row headers fixed; a scale under it |
| Funnel | steps of a sequence as an ordered list: value, share of the first step and share of the previous one in text, bars centred or left-aligned |
| BarList | a ranking ("top 10"): label, bar and value per row, numbered with `ranked`, links with `href`, `limit` |
| Sparkline | a trend the size of a word (line, area or columns), an image named with the trend in words |
| DotMatrix | a trend as columns of dots, like an instrument's LED columns: each lit to where it falls between the period's quietest and busiest value, the latest with a brighter cap; an image named by a sentence; `scrub` adds a column cursor (pointer and arrow keys) with a tooltip and `onscrub`, as a slider |
| StatusLight | a lamp and a word inline, quiet when all is well and loud when not: a steady dot (`ok`), an amber triangle (`warn`), a red diamond (`down`), a breathing red dot (`live`), a hollow ring (`unknown`); the word from the labels or the children |
| AgentDesk | an agent drawn at its desk: a character (`look`: bot, headphones, cap, glasses, bun, beanie; `tone` 1-8), a monitor whose glyph and a StatusLight say the `state` (idle, working, waiting, failed, blocked, done, offline), a bubble while waiting; the caption carries the name, the word from the labels (or `stateLabel`), a `note` and children; the drawing is hidden from screen readers and its loops stop at "calm" |
| KpiCard | a headline figure: value and unit, the change with its direction (▲ ▼) and its meaning (`goodWhen="down"` when falling is good; good and bad differ by shape and are spelled out for screen readers), an optional sparkline and progress to a `target` |
| Gauge | a value inside a range as a half dial or a ring (`role="meter"`), with an optional `target` tick |
| BigNumber · IconArray · Timeline · ComparisonBar | infographic pieces: a headline figure that counts up when it scrolls into view (the server renders the final value; no count under reduced motion), a unit chart ("7 of 10", filled against hollow marks), dated events with `<time>`, and two values against each other on one split bar |
| SegmentedBar | a total split into its parts: the figure, one bar cut into segments that grow in, and a row per part with its value, share and change (up / down, spelled out for screen readers); the bar is decoration, the rows are the data |
| CohortGrid | retention by cohort as a real `<table>`: a row per starting group with its size, a column per period, each cell shaded by the share still active and printed in full; later cohorts leave the future blank; cells fade in along the diagonal |
| DashboardGrid · DashboardItem · ChartCard | a dashboard layout that answers to its container's width (4 → 2 → 1 columns, `span` per item), and the frame of a chart: title, description, `toolbar` snippet, note and source |
| RadarChart | several measures on one shape (a character's stats), for one item or up to four compared; series differ by colour, point shape and line style; same contract as the other charts (legend, empty state, "Show data" table) |
| SankeyChart | where a quantity comes from and where it goes: nodes in columns joined by ribbons as thick as the flow, laid out without a library (columns by longest path, order by the barycentre heuristic, proportional heights); names and totals in text, a node's flows highlighted on hover or focus, the "Show data" table; readable for about 5–25 nodes |
| CalendarHeatmap | activity by day as a calendar: weeks as columns, weekdays as rows, months named over their weeks, a shade per day; a real table whose cells say the date and the value, in a scrolling region with the weekdays fixed |
| CardStack | a deck looked at one card at a time: flick the top card away with the pointer, or use the buttons and ← → Home End; the position is announced, the cards behind are inert |
| RollingCounter | a number whose digits roll, each on its own wheel, to the new value; the server renders the final value and screen readers get plain text; `rollIn` rolls up from 0 when it first appears, `size="inherit"` takes the type of where it sits |
| ChartLegend | the legend the charts draw, on its own: mark, label and value per entry |
| SchemaForm | a form built from a JSON Schema: validates on submit, focuses the first error, works as the `<form>` of a SvelteKit action; lists of strings or numbers are TagInputs (`items.pattern`) and lists of objects are groups with Add and Remove (`minItems` / `maxItems`) |
| Popover | a non-modal panel anchored to its trigger |
| Tooltip | a description on hover or focus; Escape hides it (WCAG 1.4.13) |
| DropdownMenu · MenuItem · MenuSeparator · MenuLabel | an action menu: arrows, Home/End, type-ahead by letter; a MenuItem with `checked` is a `menuitemcheckbox` (or a radio with `checkType="radio"`) |
| Combobox | a field with a filterable list (ARIA 1.2, `aria-activedescendant`), ignoring case and accents |
| FloatingScene | decorative 3D backdrop of frosted glass tiles at four depths behind the content (`tiles`, `clear`, `seed`, `parallax`, `drift`, `glow`); `aria-hidden`, same layout on the server, still under reduced motion |
| ChatThread | the scrolling area of a conversation: follows the reply while it streams, stops when the reader scrolls up and offers "Jump to latest"; `role="log"` without re-reading every token |
| Terminal | what an agent runs, as a terminal that writes itself: commands typed after the prompt, output a line at a time, ✓ / ✗ / i / # marks so the kind is never colour alone; screen readers get the whole transcript at once; Replay; still under reduced motion |
| EventFeed | an agent's activity as a list where each new event enters at the top and the older ones glide down (FLIP); `limit`, tones with icons, an `item` snippet, silent unless `announce` |
| Beam | a pulse of light along a line between two elements (an agent and its tools), drawn as an SVG inside their container, edge to edge; `curvature`, `reverse`, tones; `aria-hidden`, only the line under reduced motion |
| ScenePlayer | a "video" drawn with components: timed scenes from data, play / pause, seek bar (`role="slider"`), chapters and captions read aloud; Space, K, ← →, N / P; never autoplays under reduced motion |
| ProgressiveBlur | a blur that grows toward one edge of its positioned parent (`side`, `size`, `strength`): three stacked backdrop-filter layers with shorter masks, one layer on touch screens, nothing without `backdrop-filter`; `aria-hidden`, no JavaScript |
| GlassPanel | a pane of liquid glass over an image or a 3D scene: tinted, saturated blur, a light inner edge and a specular rim that follows the pointer; `liquid` bends what is behind through an SVG displacement in Chromium (frosted glass elsewhere, a solid surface without `backdrop-filter`); `as` for the element, no role of its own |
| ReadingProgress | a thin accent bar that fills as the reader scrolls: the whole page with CSS alone (scroll-driven animation), or one `target` element measured once per frame; `fixed` at the top or `absolute` under a sticky header; `aria-hidden`, fills from the start edge in RTL too |
| ThemeScope | tokens on a container: Shadow DOM and a bridge to `--kitsuden-*` |
| ThemeToggle | the dark/light switch: sets `data-tallao-theme` on `<html>`, remembers it, reveals it with `themeTransition` |
| PromptInput · ToolCallCard | chat input with # and @ mentions, and a tool call with approve / reject |
| Thinking | a model's reasoning as one quiet line: a soft shimmer, a live `summary` and the elapsed time while `running`, "Thought for 12 s" when done, and the trace (`steps`, content) behind a disclosure; the end is announced once |
| StreamingText | an answer drawn as it arrives (`text` that grows, or an async iterable in `stream`): new words fade in, a caret follows, no layout jump; screen readers get it sentence by sentence from a hidden live region, never from the start again |
| ToolChips | a run of tool calls as compact chips (icon, verb, target, `+74 −41` for files) under a "4 tool calls, 2 messages" disclosure; a chip with a tool `name` unfolds a ToolCallCard |
| TaskList | live task rows: pending, running (a progress ring with a count), done, failed, each one a disclosure of its details; `variant="capsule"` is one pill with the overall progress that unfolds the list |
| ApprovalCard | a human-in-the-loop request: who asks, what will happen, the field changes (DiffView) or the call and its arguments, a risk note in words, and Reject / Edit first / Approve with async busy states, Mod+Enter and Mod+Backspace while focus is in the card, and an outcome line once decided |
| ContextCards | what the model was given (files, records, links) as small cards with a type icon, a note and a remove button that hands the focus on |
| RecommendationCard · InsightCard | a suggestion with its reasons, a confidence in bars and words and one primary action; and something noticed in the data: a sentence, the figure with its change and sparkline (a KpiCard without its frame) and a link |
| Steps · SuggestionChips · CodeBlock · Sources · UsageMeter | an agent's plan step by step, single-use suggestions, code with a copy button, cited sources and quota usage |
| FlowNode | one editable step of a flow you build or watch run (a bot command, a workflow): number, tinted icon, detail, actions, and run states in words |
| ColorPicker | a hex colour (bindable) from a saturation/brightness area, a hue slider, optional opacity, a hex field and preset swatches; APG sliders with Shift steps; submits with `name`; inline or in a Popover (`inline={false}`) |
| EmojiPicker | an inline emoji panel: search, category tabs, an APG grid with a roving tabindex, recently used (bindable), custom image emoji; an optional `trigger` opens it in a Popover |
| TemplateTextarea | a textarea that autocompletes `{variables}`: the trigger opens a listbox (aria-activedescendant), Enter or Tab inserts `{name}` |
| PasswordStrength | a password meter (`role="meter"`) scoring 0–4 with a written verdict and short hints; `estimatePassword` is exported |
| WheelPicker · TimeWheel · DateWheel | an iOS-style scroll wheel (APG spinbutton, scroll-snap, a 3D cylinder), and time and date wheels built on it; `name` submits them in forms |
| HoldToConfirm | a button that acts only when held (pointer, Space or Enter) for `duration`: the fill drains if released early; `tone="danger"`, a hint read as its description, an `icon` that shakes on start; the fill steps under reduced motion |
| SlideToConfirm | a handle to drag to the end of a track (`role="slider"`: arrows, End completes, Home resets); completes by itself past `threshold`, springs back short of it; `resetAfter`, `disabled`, `handle` snippet |
| InlineConfirm | a button that turns in place into "Are you sure? [Confirm] [Cancel]": focus on Cancel, Escape or leaving reverts, focus returns to the button |
| RadialMenu | a round trigger that fans `items` out in an arc (`radius`, `spread`, `startAngle`, `stagger`), each with its label written; an APG menu (arrows go round the circle, Escape returns focus) in the top layer |
| HoverCard | a rich preview card on hover (after `delay`) or focus, kept open while the pointer or focus is on it, Escape closes it (WCAG 1.4.13); trigger snippet as in Popover |
| AvatarGroup | overlapping Avatars as a list: at most `max` faces and a "+N" chip read with the full count (`total`); sizes and shapes, optional name `tooltip` |
| SwipeDeck | a pile of cards to decide one by one: drag the top card left or right, or use the always visible decision buttons or ← →; undo, an announcement per decision and an empty state |
| DynamicIsland | a pill for a top bar that morphs (spring) between a dot + short text or timer and an expanded panel (progress, actions); a disclosure with Escape, a polite announcement for new activities, a queue that cycles only at the "full" motion level with a Next button |
| HubDiagram | a hub with spokes to nodes (icon, label, status in words and glyph) and packets of light along the spokes: `pulse(nodeId, "in" \| "out")` via bind:this or a `packets` prop, optional `ambient` round; nodes are buttons with `onselect`; an HTML list over an aria-hidden SVG |
| SegmentCountdown | a countdown to `until` in segments of days, hours, minutes and seconds with rolling digits; a `role="timer"` sentence that changes at most once a minute, a polite "Time is up" and `onend`; the server renders the remaining time once (`now`) |
| WorldClock | local times of several IANA zones via Intl, day or night in words, the offset from the viewer (after mount), optional analogue faces; updates on the minute while visible; `now` for SSR |
| DotGlobe | a turning sphere of dots drawing the land from a built-in 4° mask, with `points` sized by value, great-circle `arcs` that grow in and carry pulses, and a `hub`; `speed`, `tilt`, `density`, `dotShape`, drag with inertia; with `label` a focusable `role="img"` turned by the arrow keys, with a hidden list of points and arcs; a dotted disc on the server |
| ThinkingOrb | a breathing 3D dot sphere for an assistant: `state` idle / thinking / speaking (ripples with `level` 0–1) / listening, leaning toward the pointer; `aria-hidden`, with an optional polite `status` (or `announce`) |
| ParticleField | dots that fill their positioned parent, scatter from the pointer and spring back, morph into a `shape` (sphere, ring, grid, or `text`), and send a shockwave on press; `aria-hidden`, lets clicks through |
| AsciiWake | a turning cube, torus or sphere drawn in glyphs (`glyphs`: classic, blocks, dots, binary); the pointer leaves a wake, a press sends a ring; `aria-hidden` |
| Metaballs | merging blobs traced with marching squares; `loading` makes it a `role="status"` loader with `label`, otherwise decoration; an SVG blur-and-contrast stand-in on the server |
| EdgeLight | a wrapper whose border glows toward the pointer (a masked conic and radial ring); `color` (a token or an rgb triplet), `intensity`, `radius`; a static edge on touch, at "calm" and under reduced motion |
| TiltCard | a card that tilts in 3D toward a fine pointer, with a glare; `max`, `glare`, `perspective`; flat under reduced motion and while focus is inside |
| GlassBubble | a draggable round lens that magnifies and refracts the content it wraps, with a coloured rim fringe; an SVG backdrop filter in Chromium, a scaled inert copy elsewhere; `x`/`y` bindable, `size`, `zoom`, `refraction`, `mirror` |
| SpeechBubble | a short line said by something on screen, with a tail toward the speaker (`tail`: bottom, top, left, right, none), a `tone` for the border and an `icon`; `pixel` draws it as pixel art (notched corners, stepped tail, mono font); `bob` floats it (ambient) |
| PixelSprite | pixel art written as rows of palette keys, one SVG path per colour, crisp at any `scale`; `frames` play as a sprite sheet with CSS `steps()` at `fps`, ambient by default (only at "full"), first frame under reduced motion; decoration unless `label`; `pixelPaths()` and `pixelSize()` exported |
| Grain | a film-grain overlay (inline SVG feTurbulence), aria-hidden and inert to the pointer; `opacity`, `scale`, `blend`, `animated` (ambient); also the `.ta-grain` class in `tallao/base.css` |
| Confetti | `<Confetti fire={…}>` around `confetti()` from `tallao/motion`: a canvas burst from the wrapped element whenever `fire` changes; nothing under reduced motion |
| Price | an amount in its `currency` and `locale` with tabular figures; `compareAt` strikes the previous price and says "Before" to a screen reader; `from` for the lowest of several |
| ProductCard | a product in a listing: photo, name, one `detail` line, Price, `badge`, `soldOut`, `colors`; one stretched link named by the product, the name a heading (`level`), `actions` above the link; no hydration needed |
| SwatchPicker | native radios drawn as colour or texture samples, the chosen name in words, `soldOut` options crossed but selectable; submits with `name` |
| MediaGallery | a product's photos: a large one and a rail of thumbnails (`rail`: end or bottom) as APG tabs; the rail becomes a row when the gallery is narrow; `index` bindable |
| CartLine | one product in a cart: photo, variant, quantity stepper up to `max`, line total and remove, with controls named after the product; the page owns the state |
| GameMap (`tallao/map`) | Leaflet with the kit's theme |
| Stage | a fixed-size scene (`width` × `height` in its own units) scaled to the width it is given; `pixelated` snaps the scale to whole numbers; `zoomable` adds zoom buttons (`tools`: top or bottom corner), Ctrl/⌘ + wheel, drag and keys (+, −, 0, arrows) and never clicks what a drag started on; `overlay` at the page's size; `--ta-stage-scale` on the scene for labels that keep the page's size; a group named by `label` |
| CodeEditor (`tallao/code`) | CodeMirror 6 with the kit's theme (Markdown, JSON, JS/TS); before it loads, and without JavaScript, it is a `<textarea>` submitted with the form |
| BlockEditor (`tallao/editor`) | a writing canvas on ProseMirror with the value as JSON: Markdown shortcuts as you type, `/` opens an insert menu (a listbox the text controls), a formatting toolbar over a selection (Alt+F10), a block handle to insert and drag, Alt+Shift+arrows to move a block; the app's own cards (`cards` + the `card` snippet) live in the text as atoms; whatever it does not know (a block, an inline element, a mark) is kept and given back unchanged; `parseHTML()` opens HTML (tables, images and embeds kept as HTML cards, `<sup>`, `<mark>`… kept with their tag); `renderHTML()` gives the HTML on a server and before it loads; `name` submits the JSON with the form |

## Motion

`tallao/motion` is a small transition library on the kit's motion tokens
(`--ta-duration-fast | base | slow`, `--ta-ease-out | in-out | spring` in `tokens.css`; and how
far things move: `--ta-motion-distance`, `--ta-motion-blur`, `--ta-motion-scale`):

```svelte
<script>
  import { rise, collapse, stagger, press, shake } from "tallao/motion";
</script>

{#each items as item, i (item.id)}<li in:rise={stagger(i)}>{item.title}</li>{/each}
{#if open}<div transition:collapse>…</div>{/if}
<button {@attach press()} onclick={() => valid || shake(field)}>Save</button>
```

| Kind | What there is |
| --- | --- |
| Svelte transitions | `fade`, `rise`, `scaleIn` (overlays), `slide` (sheets), `collapse` (height auto), `blurSwap` (one label or icon for another, inside a `{#key}`), `stagger(i)` for a list, `crossfade()` for an item that changes place |
| Attachments | `press()`, `shimmer()`, `drawCheck()` (a stroke that draws itself), `rollNumber(value)`, `tabIndicator(active)`, `tilt()` (depth under the pointer: `--ta-tilt-x/y` from -1 to 1 for a lean, layers that drift, a light that follows; `area: "window"` for a full-page scene), `impact()` (an anime impact frame on a confirm) |
| Functions | `shake(node)`, `viewTransition(update, { direction })` (`"forward"` or `"back"`: the page drifts the way the person goes), `depthTransition(update, { direction, duration })` (pages that fly back and forward in 3D), `themeTransition(update, { from, style, duration })` (`circle`, `ink`, `pour`, `fade`), `confetti(options)`, `playImpact(el)`, `prefersReducedMotion()` |
| Motion level | `motionLevel()`, `setMotionLevel("full" \| "calm" \| "reduce" \| null)`, `ambientMotion()`, and `motion.level` / `motion.ambient` (reactive) |

`themeTransition` switches the theme inside a View Transition revealed from the click: a clean
`circle`, an `ink` blot with a ragged edge, or a `fade`. Its CSS is in `tallao/base.css`; a site
swaps the ink brush with its own `--ta-ink-mask`. `impact()` squashes the element while pressed
and plays a burst on one shared canvas over the page on click: `flavor: "manga"` (clouds and
ドン!) or `"nordic"` (frost, slashes and runes), `intensity: "light"` for secondary actions,
`words`, `color` (or `--ta-impact-color`). Inspired by sakuga-vfx (MIT), written from scratch.

Everything else is 120–240 ms, on opacity and transform, interruptible and safe to import on the
server (a reveal lasts 650 ms by default, an impact about a second). Reduced motion is one switch: the system setting, or `data-tallao-motion="reduce"` on
`<html>` (an app setting; `"full"` overrides the system). The tokens drop to no duration, the
library stops moving, and the kit's own components (dialogs, sheets, menus, popovers, tooltips,
the Combobox list, toasts, the Tabs underline, the Accordion, new DataTable rows, FlowNode's
running ring) follow.

Between the two sits `"calm"`, for an effects setting a person chooses: what answers them still
moves (menus, tabs, toasts, spinners), and ambient loops stand still (Beam's pulse, FloatingScene's
drift, the aurora Button, the live dots of Badge, Sidebar, StatusBar and SyncStatus). Mark an
app's own loops with the `ta-ambient` class (from `tallao/base.css`), and gate a canvas or a shader
on `motion.ambient`. Keeping the choice is the app's: set the attribute before the first paint.

```svelte
<script>
  import { motion } from "tallao/motion";
  $effect(() => {
    if (!motion.ambient) return;
    return startShader(canvas); // stops when the level leaves "full"
  });
</script>
<MenuItem checkType="radio" checked={motion.level === "calm"} onclick={() => motion.set("calm")}>Calm</MenuItem>
```

### Sound

`tallao/sound` synthesises a dozen interface sounds with WebAudio (no audio files): `tick`,
`click`, `toggleOn`, `toggleOff`, `success`, `error`, `notify`, `open`, `close`, `hover`, `type`,
`whoosh`. Sound is **off** until the app calls `setSoundEnabled(true)` from a setting the person
chooses; the AudioContext starts on the first sound after a user gesture.

```svelte
<script>
  import { play, sound, setSoundEnabled } from "tallao/sound";
</script>

<Switch onchange={(on) => play(on ? "toggleOn" : "toggleOff")} />
<button {@attach sound("click")}>Save</button>
```

`setVolume(0–1)`, `soundEnabled()`, `soundSettings` (bindable) and `setRespectReducedMotion(true)`
(mute it too when reduced motion is on) complete it.

## An instrument panel

For a console that should read as a cockpit (a bot's control panel, a game's HUD), `tallao/base.css`
has two utility classes and the charts take two tokens. All of it is opt-in.

| Piece | What it does |
| --- | --- |
| `ta-cut` (`ta-cut-sm`) | two corners cut at 45° and two barely rounded (`corner-shape: bevel round`, rounded where the browser lacks it), with two small corner marks inside; `-sm` for chips and rows, without marks. Tokens: `--ta-cut-bevel`, `--ta-cut-round`, `--ta-cut-bevel-sm`, `--ta-cut-round-sm`, `--ta-cut-mark` |
| `ta-lock` | on something a person can open: four brackets close in around it on hover and on keyboard focus inside it. Stays at the "calm" motion level, instant at "reduce". Token: `--ta-lock-color` |
| `--ta-chart-grid-dash`, `--ta-chart-grid-width` | the guide lines of BarChart, LineChart and ScatterChart as dots (`1 5`); the base line stays solid |
| BarList `segmented` | each bar as a row of LED segments |
| StatusLight, DotMatrix | a lamp and a word for one state in a line of text; a trend as columns of dots |
| AgentDesk | who is doing what on a team of agents or people: one desk per member, for an office floor |
| Stage, PixelSprite, SpeechBubble | the same floor as a pixel-art room: a scene that scales crisply, characters and props drawn as text, and what each one says |

```svelte
<a href="/modules/welcome" class="ta-cut ta-lock">…</a>
<style>
  :root { --ta-chart-grid-dash: 1 5; --ta-lock-color: rgb(0 229 255); }
</style>
```

## How an app uses it

<p align="center">
  <img src="assets/readme/how-it-is-used.svg" width="100%" alt="How an app uses tallao. The package exports tallao (components, toast, setLabels), tallao/map (GameMap, with leaflet and sveaflet), tallao/code (CodeEditor, with CodeMirror 6), tallao/tokens.css (every --ta-* variable) and tallao/base.css. An app installs it with pnpm add tallao, or copies a component with internal/, utils.ts and the two CSS files. It needs Svelte 5.29 or later. It runs in SvelteKit (server rendering and hydration, stable ids from $props.id(), controls that submit with name), in Astro islands (setDefaultLabels; NavMenu and BottomNav need no hydration) and in Kitsuden kon views (custom elements in a Shadow DOM, wrapped in ThemeScope, which maps --kitsuden-* to --ta-*).">
</p>

The sections below explain each path in the diagram: texts, server-rendered navigation, the
floating layer, SvelteKit, touch, Shadow DOM and themes.

## Language of the texts

The texts the kit adds on its own (close buttons, "no results", tool call states…) are in
English by default; Spanish is included. For the whole application, in the root component:

```svelte
<script>
  import { setLabels, es } from "tallao";
  setLabels(es); // or setLabels({ ...es, close: "Salir" })
</script>
```

An explicit prop (`closeLabel`, `emptyText`, ToolCallCard's `labels`…) takes precedence over this.

If there is no common root component (Astro islands: each one is its own root),
`setDefaultLabels(es)` changes the kit's starting texts everywhere, without context. It is module
state: on the server every request shares it, so with several languages call it only in the
browser.

### Triggers

Popover, Tooltip and DropdownMenu take their trigger as a snippet, with the props it must carry
(`aria-*`, events and the element reference):

```svelte
<DropdownMenu label="Project actions">
  {#snippet trigger(props)}<Button {...props}>Actions</Button>{/snippet}
  <MenuItem onSelect={edit}>Edit</MenuItem>
  <MenuSeparator />
  <MenuItem variant="danger" onSelect={remove}>Delete</MenuItem>
</DropdownMenu>
```

## Navigation on server-rendered sites

NavMenu and BottomNav are plain markup that works without hydration: render them from an Astro
page with no `client:` directive. Snippets (your own icon set) cannot come from Astro, so put
them in a small Svelte wrapper and render that:

```svelte
<!-- GamesMenu.svelte -->
<script>
  import { NavMenu } from "tallao";
  import { Gamepad2 } from "lucide-svelte";
  let { groups } = $props();
</script>

<NavMenu label="Games" {groups}>
  {#snippet icon(item)}<Gamepad2 size={18} />{/snippet}
</NavMenu>
```

NavMenu is a `<details>`: without JavaScript it opens and closes with its trigger only (Escape
and a click outside need hydration), and `align="end"` keeps a menu at the right end of a
header inside the screen. BottomNav leaves a spacer of its own height where it is rendered; to
pad the page yourself, use `padding-bottom: calc(var(--ta-bottom-nav-height) +
env(safe-area-inset-bottom))` and `spacer={false}`.

## The floating layer

Popover, Tooltip, DropdownMenu and Combobox share `src/lib/internal/`:

- **The browser's top layer** (Popover API, `popover="manual"`): the panel sits above any
  `z-index` or `overflow: hidden` without moving in the DOM, so it inherits the tokens and works
  inside a Shadow DOM.
- **Positioning** with [Floating UI](https://floating-ui.com): it flips and shifts at the edges,
  and repositions on scroll or resize.
- **A layer stack**: Escape closes only the top layer (and not the `<dialog>` that contains it);
  a click outside closes the layers that do not contain it.
- **Enter and exit**: each layer (DropdownMenu, ContextMenu, Popover, Tooltip, the Combobox list,
  DatePicker's calendar, toasts, and Dialog, Sheet and Command through Dialog) fades in from
  `@starting-style` with a small scale or lift, and fades out when it closes: `display` and
  `overlay` transition with `allow-discrete`, so the browser keeps it painted in the top layer
  until it has gone. `--ta-duration-enter` / `--ta-duration-exit` and `--ta-ease-enter` /
  `--ta-ease-exit` set the timing; under reduced motion nothing moves.

### Glass or solid: the floating surface tokens

Every floating surface (menus, context menus, popovers, the Combobox list, DatePicker's calendar,
dialogs, sheets, the Command palette, toasts, MegaMenu's panel, SelectionBar, StatusBar) reads
these tokens, each with a fallback in the component, so leaving them unset keeps today's solid
card (also inside a Shadow DOM without `tokens.css`):

| Token | What it is | Default |
| --- | --- | --- |
| `--ta-float` | surface colour, as an RGB triplet (`24 24 27`) | `var(--ta-surface)` |
| `--ta-float-alpha` | its opacity, 0 to 1 | `1` |
| `--ta-float-blur` | a length, applied as `backdrop-filter: blur(…)` | `0px` |
| `--ta-float-edge` / `--ta-float-edge-alpha` | the 1px border's colour (RGB triplet) and opacity | `var(--ta-border)` / `1` |
| `--ta-float-ring` | an extra shadow drawn first (an inner luminous line) | none |

```css
/* Glass, for the whole app (or any ancestor of the layers). */
:root {
  --ta-float-alpha: 0.78;
  --ta-float-blur: 16px;
  --ta-float-edge: 255 255 255;
  --ta-float-edge-alpha: 0.1;
  --ta-float-ring: inset 0 1px 0 rgb(255 255 255 / 0.06);
}
```

Keep `--ta-float` a colour text reads on without the blur: a browser without `backdrop-filter`
draws only the colour. Tooltip is not a surface but an inverted label (text colour as its
background), so it does not read them.

## SvelteKit

tallao works in SvelteKit as is (tested with SvelteKit 3; SvelteKit 2 consumes the same format
but is not tested): it is published with `svelte-package`, so SvelteKit compiles the components
for the server and for the browser. Ids come from `$props.id()` (the same on both sides),
nothing touches `window` on import, the `setLabels` texts travel through context (per request)
and `toast()` does nothing on the server (there the module is a single one for all requests).

```svelte
<!-- src/routes/+layout.svelte -->
<script>
  import "tallao/tokens.css";
  import "tallao/base.css";
  import { Toaster } from "tallao";
  let { children } = $props();
</script>

{@render children()}
<Toaster />
```

**SvelteKit forms.** With `name`, each control is submitted in a `<form method="POST">` like a
native one, also without JavaScript: Switch (like a checkbox), Combobox (one or several values),
KeyValueEditor (`name[key]`), DatePicker (ISO), FileUpload (the files, dropped ones included)
and CodeEditor.

SchemaForm is the `<form>` itself: with `name`, its fields are submitted as `name.field`, and an
invalid submission stops before `enhance` sends it.

```svelte
<script>
  import { enhance } from "$app/forms";
  import { fromAction } from "svelte/attachments";
  import { SchemaForm } from "tallao";
</script>

<SchemaForm {schema} name="post" method="POST" {@attach fromAction(enhance)} />
```

`kit-check/` is a SvelteKit 3 app that uses the package like any project and tests it in CI: the
prerender comes out complete and with no state shared between pages (`check-prerender.mjs`), and
in Chromium hydration gives no mismatches, the server ids are the ones that stay and everything
responds afterwards (`tests/hydration.spec.ts`).

```bash
pnpm kit:check
```

## Touch and phones

Every control the kit draws has a 44px touch target under `@media (pointer: coarse)`: either
the control grows (fields, list items, buttons) or, where growing would change the drawing
(an alert's ×, a chip, a copy button, a "show data" toggle), an absolutely positioned `::after`
widens only the hit area. Fields switch to 16px text so iOS does not zoom on focus.
`tests/dom/touch-targets.test.ts` compiles every component that renders its own control and
fails if its CSS has no such rule, so a new component cannot ship without one.

No text the kit draws is under 12px (0.75rem), captions, badges and chart axes included;
`tests/ssr/text-size.test.ts` fails on a smaller font-size.

On phones, Dialog (and Sheet, Command, ConfirmDialog) uses `dvh` heights, less padding and a
footer that wraps; floating lists (Combobox, DropdownMenu, ContextMenu) flip, shift and cap
their height at the room left on screen, so they stay usable with the on-screen keyboard
open; the Toaster keeps clear of the safe areas and of a BottomNav, which publishes
`--ta-bottom-nav-offset` while it is shown.

## Inside a Shadow DOM

`tokens.css` defines the tokens on `:root`, which does not reach inside a Shadow DOM. Wrap the
view in `<ThemeScope>`: with `source="kitsuden"` (the default) each `--ta-*` takes the
`--kitsuden-*` variable from the Kitsuden admin, which does cross through inheritance; with
`source="tallao"` it uses the kit's own values. This is how kon views (custom elements) are
built with tallao.

## Themes

Every colour is a `--ta-*` variable in `tokens.css`. Dark theme by default;
`data-tallao-theme="light"` on `<html>` switches to light. Change a variable and the whole kit
is re-themed.

## For AI agents

[AGENTS.md](AGENTS.md) is the guide for coding agents, both those changing the kit and those
building an app with it: entry points, the component map by family, the conventions the code
follows (runes, tokens, labels, SSR, 44px touch targets), commands, tests and the rules a change
must keep. Claude Code reads it through [CLAUDE.md](CLAUDE.md).

- **`npx tallao init`** writes the kit's rules for coding agents into the app: a block in
  `AGENTS.md` (between `<!-- tallao:start -->` and `<!-- tallao:end -->`) with the rules (start
  from a starter, no loose `<div>` layouts or fixed `style=` values, tokens only, run `doctor`)
  and the component index; for the agents the project already uses, `CLAUDE.md` plus the
  [`build-with-tallao`](.claude/skills/build-with-tallao/SKILL.md) skill (`--skill user` puts it
  in `~/.claude/skills` for every project), `.cursor/rules/tallao.mdc` or `GEMINI.md`.
  `--agent claude,cursor` picks them, `--mcp` also registers the MCP server below, `--dry-run`
  only lists the files. After installing a new version, `npx tallao upgrade` refreshes what init
  wrote and lists the CHANGELOG versions since.
- **From an idea to a screen**: `npx tallao build "a support chat with approvals"` names the
  starter to begin from and the components the idea needs; `npx tallao starter agent
  src/routes/agent/+page.svelte` writes it (`agent`: an agent run; `admin`: list and detail pages;
  `dashboard`: a public report). Starters are generated from the demos (`pnpm starters`), so they
  always build against the version you installed.
- **Lookups**: `npx tallao component Button` (import, usage, props, accessibility),
  `npx tallao component --list`, `npx tallao search "date range"` (components, starters and
  tokens in one search), `npx tallao tokens accent`. `--detail brief|compact|full` sets how
  much each prints.
- **Keeping the app sound**: `npx tallao doctor` checks the Svelte version, that `tokens.css` and
  `base.css` are imported, that every name imported from `tallao` exists and that the agents'
  block is current; it exits with 1 when a check fails, for CI. `npx tallao swizzle Button` copies
  a component's source into `src/lib/tallao` to change it; `npx tallao theme eject` copies
  `tokens.css` to change its values.
- **Measuring the app in a browser**: `npx tallao ux --url http://localhost:5173/ --url http://localhost:5173/settings`
  (or `--serve build --url / --url /settings` for a built folder) opens each page in the installed
  Edge or Chrome and measures it: axe with contrast, values that are not `--ta-*` tokens, 44px
  touch targets, sideways overflow at 320px, a visible focus ring on every Tab stop, animations
  left running under reduced motion, text cut off when it runs 40% longer, and a screenshot
  compared with the last accepted one, in dark and light. It writes `ux/out/report.md`;
  `--accept` saves the run as `ux/baseline.json`, and after that it exits with 1 only when a page
  has more errors than accepted, for CI. `--scope main` measures part of the page. It needs
  `playwright-core` and `axe-core` in the app (`pnpm add -D playwright-core axe-core`).
  In GitHub Actions, after the app's build step (with `CI` set it uses Playwright's Chromium,
  and the baseline is best taken there too, so CI compares like with like):

  ```yaml
  - run: npx playwright-core install --with-deps chromium
  - run: npx tallao ux --serve build --url / --url /settings
    env:
      CI: "1"
  - if: always()
    uses: actions/upload-artifact@v4
    with:
      name: tallao-ux-report
      path: ux/out/
  ```

  For a coding agent, the `build-with-tallao` skill that `npx tallao init` installs already says
  to run it on the pages it touched before finishing.
- **Made for agents**: every command takes `--json` and answers with one object,
  `{ apiVersion, type, ok, data, meta }`, or `{ apiVersion, type: "error", ok: false, error: { code, message }, meta }`
  with a stable `code` (`E_UNKNOWN_COMPONENT`, `E_EXISTS`, `E_USAGE`…); exit code 1 on an error,
  2 on a usage error. `npx tallao manifest --json` describes every command, option, response and
  error code.
- **MCP server**: `npx tallao mcp` (no dependencies; `pnpm mcp` in a clone) answers an agent's
  questions about the kit over stdio: `list_components`, `search_components`, `get_component`
  (import line, props, a working example, the accessibility contract), `get_setup`,
  `list_starters` and `get_starter`, plus one tool per read-only command (`suggest_composition`,
  `search`, `list_tokens`, `check_project`, `cli_manifest`) that answers the command's JSON,
  and `ux_check`, which runs `tallao ux` on pages of this machine (localhost, or paths of a
  built folder with `serve`) and returns its report; it never accepts a baseline.
  `npx tallao mcp --http` serves the same over Streamable HTTP at `http://127.0.0.1:7341/mcp`
  (`--http <port>`, `--host <address>`; requests from another origin are refused).
  In a client's MCP settings:
  `{ "mcpServers": { "tallao": { "command": "npx", "args": ["-y", "tallao", "mcp"] } } }`.
  The same index for agents that read files is `llms.txt`, also exported as `tallao/llms.txt`.
- [`.claude/settings.json`](.claude/settings.json): shared permissions. The check, test and build
  scripts, commits and pushes on a branch, and opening PRs are allowed; reading `.env` files,
  pushing to `main`, force pushes, merging and publishing are denied.
- [`.claude/skills/`](.claude/skills): [`build-with-tallao`](.claude/skills/build-with-tallao/SKILL.md) (ships in the package; `init` installs it), [`new-component`](.claude/skills/new-component/SKILL.md),
  [`fix-component`](.claude/skills/fix-component/SKILL.md) and
  [`release-check`](.claude/skills/release-check/SKILL.md), plain Markdown any agent can follow.

## Development and tests

```bash
pnpm test      # vitest: behaviour, keyboard and axe (jsdom) + server rendering (Node)
pnpm check     # svelte-check
pnpm package   # builds the package into dist/ and checks it with publint
pnpm dev       # the demo
pnpm docs:dev  # the docs (docs/): every component live; pnpm docs:check type-checks every demo
pnpm ux        # tallao-ux: every demo measured in the browser (ux/out/report.md); pnpm ux button input for some
pnpm ux:self-test  # each tallao-ux check must catch a problem planted for it
```

CI (`.github/workflows/ci.yml`) runs `check`, `test`, `package` and `build:demo` (the demo's
production build), then `kit-check/` (the same as `pnpm kit:check`) and `pnpm ux` (fails only when
a component has more errors than `ux/baseline.json` accepts), on every push to `main` and
every pull request. Setup, what each test enforces and how to add a
component are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Contributing, security and licence

- [CONTRIBUTING.md](CONTRIBUTING.md): setup, commands, adding a component and the pull request
  checklist. Open an issue first for a new component (there is a template).
- [SECURITY.md](SECURITY.md): report vulnerabilities privately through
  [GitHub private vulnerability reporting](https://github.com/tallao-ui/tallao/security/advisories/new),
  not in public issues.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- [CHANGELOG.md](CHANGELOG.md): every prop, text and class change by version.

[MIT](LICENSE).
