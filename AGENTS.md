# tallao: notes for AI agents

Read by Codex, Claude Code (through `CLAUDE.md`) and other agents, both those working on this
repository and those building an app with the kit. The human documentation is `README.md`; the
history of every prop, text and class is `CHANGELOG.md`.

## What this repository is

A **Svelte 5** UI kit for generative interfaces, extracted from the Kitsuden admin and decoupled
from Tailwind, stores and APIs. Plain CSS on `--ta-*` tokens, accessible by keyboard and screen
reader, SSR-ready (SvelteKit). It is published with `svelte-package` and installed from GitHub; the
Kitsuden admin views and kons use it, and so do Astro sites as islands.

## Using the kit in an app

```bash
pnpm add tallao   # from npm; `pnpm add github:tallao-ui/tallao` builds main through `prepare`
```

```svelte
<script>
  import "tallao/tokens.css";
  import "tallao/base.css";
  import { Button, Dialog, DropdownMenu, MenuItem } from "tallao";
</script>
```

| Entry point | What it holds |
| --- | --- |
| `tallao` | every component, `toast()` / `toasts`, `setLabels`, `setDefaultLabels`, `useLabels`, `en`, `es`, `cn`, and the public types |
| `tallao/map` | `GameMap` (optional peers `leaflet`, `sveaflet`) |
| `tallao/code` | `CodeEditor` (optional peers `@codemirror/*`, `@lezer/highlight`) |
| `tallao/editor` | `BlockEditor` and `parseHTML` (optional peers `prosemirror-*`; `parseHTML` runs in the browser), and `renderHTML`, `splitBlocks`, `plainText`, `safeHref`, `emptyDoc`, `HTML_KIND`, `UNKNOWN_KIND` and the document types, which need no peer and run on a server |
| `tallao/motion` | transitions (`fade`, `rise`, `scaleIn`, `slide`, `collapse`, `blurSwap`, `stagger`, `crossfade`), attachments (`press`, `shimmer`, `drawCheck`, `rollNumber`, `tabIndicator`, `tilt`, `impact`) and `shake`, `viewTransition`, `depthTransition`, `themeTransition` (circle, ink, pour, fade), `confetti`, `pourFrames`, `playImpact`, `prefersReducedMotion`, and the motion level (`motionLevel`, `setMotionLevel`, `ambientMotion`, `motion`) |
| `tallao/tokens.css` | every `--ta-*` variable; dark by default, `data-tallao-theme="light"` on `<html>` for light |
| `tallao/base.css` | base styles, and the opt-in utility classes `ta-ambient` (a loop that stops below the "full" motion level), `ta-cut` / `ta-cut-sm` (cut corners with corner marks) `ta-lock` (brackets on hover and focus) and `ta-grain` / `ta-grain--animated` (film grain) |
| `tallao/sound` | WebAudio-synthesised UI sounds: `play`, the `sound` attachment, `setSoundEnabled` (off by default), `soundEnabled`, `setVolume`, `setRespectReducedMotion`, `soundSettings`, `SOUND_NAMES` |

Requires Svelte 5.29 or later (`peerDependencies`). Before using a component, read its header
comment in `src/lib/components/<name>.svelte` and its `Props` interface: they are the reference,
not your memory of other kits. Do not invent props, variants or snippets.

- **Triggers.** Popover, Tooltip and DropdownMenu take the trigger as a snippet and hand it the
  props it must carry: `{#snippet trigger(props)}<Button {...props}>…</Button>{/snippet}`.
- **Texts.** The kit's own texts are English by default; `setLabels(es)` in the root component
  switches them (per request, through context). With no common root (Astro islands),
  `setDefaultLabels(es)`, only in the browser when a server serves several languages. An explicit
  prop (`closeLabel`, `emptyText`, ToolCallCard's `labels`…) wins over both.
- **Field.** Put the control in `<Field label="…">`: it is named by the label text alone, even
  with a button beside it (PasswordInput's toggle, an Input and a Button); `hint` and `error`
  describe it. Do not add an `aria-label` that repeats the label.
- **Forms.** With `name`, Switch, Combobox, KeyValueEditor, DatePicker, FileUpload and CodeEditor
  submit in a plain `<form method="POST">`, also without JavaScript. SchemaForm is the `<form>`.
- **Shadow DOM.** `:root` tokens do not reach inside a Shadow DOM: wrap the view in
  `<ThemeScope>` (`source="kitsuden"` maps `--kitsuden-*` to `--ta-*`). This is how kon views
  (custom elements) use the kit.
- **Server-rendered navigation.** NavMenu, MegaMenu and BottomNav are `<details>`-based markup that
  works with no hydration.
- **Starters and the CLI.** `npx tallao starter <agent|admin|dashboard> <path>` writes one of the
  compositions below into the app with package imports, and `npx tallao build "<idea>"` says
  which one and which components; `npx tallao component <Name>` prints a component's contract,
  `npx tallao search <words>` finds components, starters and tokens, `npx tallao doctor` checks
  an app (exit code 1 on a failure), `npx tallao ux --url <page>` measures its pages in a real
  browser (axe with contrast, tokens, targets, overflow, focus, reduced motion, long text); `npx tallao init` writes these rules into the app's own
  agent files. `--json` on each; `npx tallao manifest --json` lists them all. In this repository the
  starters are generated from the demos: after changing `src/AgentDemo.svelte`,
  `src/AdminDemo.svelte` or `src/DashboardDemo.svelte`, run `pnpm starters`.
- **Agent run screens.** `src/AgentDemo.svelte` composes a whole run (context, thinking, tool
  chips, tasks, an approval, the streamed answer, sources, usage) from the kit alone: the page
  owns the run state, the components only draw it.
- **Motion.** Use `tallao/motion` and the tokens `--ta-duration-fast | base | slow` and
  `--ta-ease-out | in-out | spring`; never a raw duration (`tallao doctor` warns about one, about
  a transition on width, height, top or left, and about importing `svelte/transition` directly).
  Distances come from `--ta-motion-distance | blur | scale`. Reduced motion is one switch (the
  system setting or `data-tallao-motion="reduce"` on `<html>`) that the library and the tokens
  honour. For an effects setting a person picks, `setMotionLevel("full" | "calm" | "reduce")`:
  `"calm"` keeps the motion that answers the person and stills ambient loops; gate a canvas or a
  shader on `motion.ambient` and mark the app's own loops with the `ta-ambient` class.
- **Admin pages.** `src/AdminDemo.svelte` is the reference for a model list page (PageHeader →
  FilterBar → SelectionBar → DataTable → Pagination) and a record detail page (PageHeader with
  Tabs → fields + DescriptionList → Timeline + DiffView → SaveBar) inside an AppShell. Copy its
  order and who owns which state; a kon view does the same inside `<ThemeScope>` with
  `<AppShell landmarks={false}>` or no shell at all.

## Component map

All under `src/lib/components/` (kebab-case file, PascalCase export in `components/index.ts`).

| Family | Components |
| --- | --- |
| Actions and feedback | Button, Badge, Spinner, Alert, Progress, Skeleton, Toaster + `toast()`, CopyButton, Stat, Icon, Avatar |
| Forms | Input, Textarea, Select, Checkbox, Label, Field, SearchInput, NumberInput, Slider, Switch, Toggle, ToggleGroup, RadioGroup, Rating, InputOTP, Combobox, KeyValueEditor, TagInput, ColorPicker, EmojiPicker, TemplateTextarea, PasswordStrength, WheelPicker, TimeWheel, DateWheel, FileUpload, ImageCropper, Calendar, DatePicker, DateRangePicker, SchemaForm, CodeEditor (`tallao/code`), BlockEditor (`tallao/editor`) |
| Overlays and menus | Dialog, Sheet, ConfirmDialog, Popover, Tooltip, DropdownMenu + MenuItem / MenuSeparator / MenuLabel, ContextMenu, Command |
| Navigation and layout | Card (+ CardHeader / CardTitle / CardContent / CardFooter), Tabs, Accordion, Breadcrumb, Pagination, Sidebar, TreeView, NavMenu, MegaMenu, BottomNav, SplitPane, Carousel, CardStack, ThemeScope, ThemeToggle |
| Storefront | ProductCard, Price, SwatchPicker, MediaGallery, CartLine |
| Admin pages | AppShell, StatusBar, PageHeader, FilterBar + FilterChip, SavedViews, EmptyState, SaveBar, DiffView, DescriptionList, Kbd |
| Data | Table (+ TableHeader / TableBody / TableRow / TableHead / TableCell), DataTable, MonthView, CompareSlider, SelectionBar, DragBoard + DropZone / DragItem, GameMap (`tallao/map`) |
| Charts and BI | BarChart, LineChart, DonutChart, ScatterChart, RadarChart, SankeyChart, Heatmap, CalendarHeatmap, Funnel, BarList, Sparkline, Gauge, ChartLegend, KpiCard, StatusTile, StatusLight, DotMatrix, BigNumber, RollingCounter, IconArray, Timeline, ComparisonBar, DashboardGrid + DashboardItem, ChartCard |
| Effects and interaction | DotGlobe, ThinkingOrb, ParticleField, AsciiWake, Metaballs (canvas 2D, no WebGL), EdgeLight, TiltCard, GlassBubble, Grain, Confetti, HubDiagram, DynamicIsland, SegmentCountdown, WorldClock, SwipeDeck, HoldToConfirm, SlideToConfirm, InlineConfirm, RadialMenu, HoverCard, AvatarGroup |
| Generative UI | PromptInput, ChatMessage, Thinking, StreamingText, Terminal, EventFeed, Beam, ToolChips, ToolCallCard, TaskList, Steps, FlowNode, ApprovalCard, ContextCards, RecommendationCard, InsightCard, SuggestionChips, CodeBlock, Sources, UsageMeter |

Shared code: `src/lib/internal/` (floating layer: top layer + Floating UI positioning + layer
stack in `layers.ts`, `position.ts`, `menu.ts`; focus, scroll lock, dates, charts, drag board),
`src/lib/i18n.ts` (the `Labels` interface and `en` / `es`), `src/lib/utils.ts` (`cn`),
`src/lib/toast.svelte.ts`, `src/lib/tokens.css`, `src/lib/base.css`. `src/App.svelte` is the demo
(`pnpm dev`), with the admin pages in `src/AdminDemo.svelte`, the agent screen in
`src/AgentDemo.svelte` and the motion stages in `src/MotionDemo.svelte`; `src/lib/motion/` is the
transition library; `llms.txt` is generated from the component sources by `scripts/llms.mjs`; `kit-check/` is a SvelteKit 3 app that consumes the package in CI.

## Conventions in the code

- **Svelte 5 runes only:** `$props()` with a typed `Props` interface, `$state`, `$derived`,
  `$effect`, snippets for content. No `export let`, no `on:` directives, no stores.
- **Header comment:** components open with `<!-- tallao — Name … -->` describing what they are and
  the contract they keep (ARIA pattern, keyboard, SSR behaviour). A new one must have it.
- **Pass-through:** `class` is merged with `cn("ta-…", className)`; many components also spread the
  remaining props (`...rest`) onto their root element, and their `Props` says so.
- **Styling:** plain scoped CSS, classes prefixed `ta-`, colours only through `--ta-*` tokens
  (`rgb(var(--ta-surface) / <alpha>)`). No Tailwind, no hard-coded theme colours.
- **Texts:** never hard-code a user-visible string. Add a key to `Labels` in `src/lib/i18n.ts`,
  give it an English value in `en` and a Spanish one in `es` (the types make both required), read
  it with `useLabels()`, and let a prop override it.
- **SSR:** nothing touches `window` or `document` on import or during server render; ids come from
  `$props.id()`, never `Math.random()`.
- **Accessibility:** follow the matching WAI-ARIA APG pattern; colour is never the only cue;
  respect `prefers-reduced-motion`. No font-size under 0.75rem (12px in SVG); one that scales is
  clamped with `max(0.75rem, …)` (`tests/ssr/text-size.test.ts`). Text on a coloured fill reaches
  4.5:1.
- **Controls inside a Field:** a control that renders a native field takes `useFieldLabel()` from
  `$lib/internal/field` and renders it as `aria-labelledby` unless it has a name of its own, so a
  Field names it by the label text alone (a wrapping `<label>` would add a button's text).
- **Floating layers:** a component that floats (`popover="manual"`) reads the surface tokens with
  their fallbacks (`rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 1))`,
  `backdrop-filter: blur(var(--ta-float-blur, 0px))`, the `--ta-float-edge*` border and
  `--ta-float-ring`) and never declares them. It enters from `@starting-style` on `:popover-open`
  and leaves with `display` / `overlay` `allow-discrete` transitions (plus a Svelte `out:` when it
  sits in an `{#if}`), as DropdownMenu does; `kit-check/tests/floating.spec.ts` samples it.
- **Motion:** durations and easings from the tokens (`var(--ta-duration-base, 180ms)`,
  `var(--ta-ease-out, ease-out)`), 120–240 ms, opacity and transform; a component that animates
  has a `prefers-reduced-motion` rule (`tests/dom/motion.test.ts` checks it). An ambient loop (one
  that runs with nobody asking: a pulse, a drift, a turning border) also stops under
  `:global([data-tallao-motion="calm"])`; a loader's spinner is not ambient and keeps turning.
- **Touch:** every control a component draws has a 44px target under `@media (pointer: coarse)`
  (the control grows, or an absolutely positioned `::after` widens the hit area). Fields use 16px
  text there. `tests/dom/touch-targets.test.ts` fails a component that lacks the rule.

## Commands

```bash
pnpm test        # vitest: dom project (jsdom: behaviour, keyboard, axe) + ssr project (Node)
pnpm check       # svelte-check
pnpm package     # svelte-package into dist/ + publint
pnpm build:demo  # builds the demo
pnpm dev         # the demo
pnpm kit:check   # the SvelteKit app in kit-check/: prerender + hydration in Chromium (Playwright)
pnpm vitest run tests/dom/<file>.test.ts   # one file
pnpm llms        # regenerates llms.txt from the component sources (the test suite checks it)
```

CI (`.github/workflows/ci.yml`) runs `check`, `test`, `package`, `build:demo` and the kit-check
build and Playwright tests on every push to `main` and every pull request.

## Tests

- `tests/dom/*.test.ts` mount components from fixtures in `tests/fixtures/` with
  `@testing-library/svelte`; `tests/axe.ts` gives `axeViolations(root)` (contrast is checked in the
  browser, not in jsdom). `tests/setup.ts` polyfills the modal `<dialog>` for jsdom.
- `tests/ssr/render.test.ts` renders the fixtures with `svelte/server`, without `window`, and
  checks the HTML is identical across renders (stable ids).
- `tests/fixtures/AllComponents.svelte` feeds the axe and SSR suites: a new component goes in it.

## Rules

- **Never break a public export.** Removing or renaming a component, prop, snippet, event, label
  key, type or token is a breaking change: it needs a deprecation path and a CHANGELOG entry that
  says so. Internal classes and data attributes can change, and the CHANGELOG notes it.
- **A new component comes with** its export in `components/index.ts` (and its types), a fixture and
  a test in `tests/dom/` (behaviour, keyboard, axe), an entry in `AllComponents.svelte`, a touch
  rule, a row in the README component table and an entry under `## Unreleased` in `CHANGELOG.md`.
- **A bug fix comes with** a test that fails without it.
- **`llms.txt` is generated:** after adding a component or changing a prop or a header comment,
  run `pnpm llms`; `tests/ssr/llms.test.ts` fails while it is stale.
- **Dependencies:** heavy libraries stay optional peers behind their own entry point (as
  `tallao/map`, `tallao/code` and `tallao/editor` do). The only runtime dependency is `@floating-ui/dom`.
- **Language:** code, comments, docs, tests and default texts are in English; Spanish lives only
  in the `es` labels.
- Never write a token or key into a file, and never commit `dist/`, `demo-dist/` or `.svelte-kit/`.

## Tools for agents

- `.claude/settings.json`: shared Claude Code permissions. `pnpm check`, `test`, `package`,
  `build:demo`, `kit:check`, single vitest files, git on a branch (`switch`, `add`, `commit`,
  `push` of that branch) and `gh pr create` / `view` / `checks` are allowed. Denied: reading
  `.env` files, pushing to `main`, force pushes, deleting remote branches, `gh pr merge` and
  `pnpm publish` / `npm publish`.

## Commits and pull requests

When the user asks for a commit or a PR: work on a branch (never commit to `main`), run
`pnpm check` and `pnpm test` first, commit with a message that says what changed and why, push
that branch and open the PR against `main` with `gh pr create`. The PR body lists what changed
and the checks that ran (and the ones that did not). A human merges; agents never merge, force
push or publish.
- `scripts/mcp-server.mjs` (`pnpm mcp` here, `npx tallao mcp` from the package, through
  `bin/tallao.mjs`): an MCP server over stdio, no dependencies, for agents building
  with the kit: `list_components`, `search_components`, `get_component` (import, props, a working
  example, the accessibility contract) and `get_setup`, all read from the same data as the docs.
- `.claude/skills/`: step-by-step skills, usable by any agent that reads Markdown:
  - `build-with-tallao`: pick and compose components for an agent run screen, an admin
    list / detail page or a public dashboard, with the motion rules (for agents using the kit);
  - `new-component`: add a component with its export, labels, touch rule, tests and docs;
  - `fix-component`: change or fix a component without breaking its public contract;
  - `release-check`: the full pre-release verification.
- `CONTRIBUTING.md`: setup, commands and the pull request checklist.
