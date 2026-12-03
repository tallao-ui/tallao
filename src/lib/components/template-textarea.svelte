<!--
  tallao — TemplateTextarea
  A textarea for message templates that autocompletes variables:

    <Field label="Welcome message">
      <TemplateTextarea bind:value name="welcome" variables={[{ name: "user", description: "Who joined", example: "Ana" }]} />
    </Field>

  - Typing the trigger ("{" by default, anywhere in a word) opens a list of the `variables` that
    match what follows it; names that start with the query come first. ArrowDown/ArrowUp move,
    Enter or Tab insert `{name}` (trigger + name + `close`) and close the list, Escape closes it,
    a click inserts too. A closing character already after the caret is not doubled.
  - It follows the WAI-ARIA combobox pattern the way PromptInput's mentions do: the textarea
    keeps focus, `aria-autocomplete="list"`, `aria-controls` the listbox and
    `aria-activedescendant` the active option; each option reads its name, description and example.
  - Variables are plain text inside the textarea: no highlighting.
  - Your own `oninput`, `onkeydown`, `onclick` and `onblur` are called after the component's.
    Inserting a variable fires `input`, so `oninput` hears it as well as `bind:value`. A key the
    list takes (arrows, Enter, Tab, Escape) reaches `onkeydown` with `defaultPrevented` set.
  - A real <textarea>: inside a Field it is named by the label text alone (useFieldLabel),
    `name` submits it in a plain <form>, and every other attribute goes to it. Same HTML on the
    server; the list needs hydration.
-->
<script lang="ts" module>
  /** A variable the template can use. */
  export interface TemplateVariable {
    /** Inserted between the trigger and the closing character: "user" → "{user}". */
    name: string;
    /** What it stands for ("The member who joined"). */
    description?: string;
    /** A sample value ("Ana"). */
    example?: string;
  }
</script>

<script lang="ts">
  import { tick } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { useFieldLabel } from "$lib/internal/field";
  import { findTrigger } from "$lib/internal/trigger";
  import { cn } from "$lib/utils";

  interface Props {
    /** The template text (bindable). */
    value?: string;
    /** The variables offered. */
    variables?: TemplateVariable[];
    /** What opens the list (default "{"). */
    trigger?: string;
    /** What closes a variable (default "}"). */
    close?: string;
    /** How many matches the list shows at most (default 8). */
    maxSuggestions?: number;
    rows?: number;
    /** Monospaced text (code-like templates). */
    mono?: boolean;
    disabled?: boolean;
    /** The native element (bind:ref). */
    ref?: HTMLTextAreaElement;
    /** Accessible name of the list; by default "Variables". */
    listLabel?: string;
    class?: string;
    /** A variable was inserted. */
    oninsert?: (variable: TemplateVariable) => void;
    /** Every change of the text, typed or inserted: an inserted variable fires `input` too. */
    oninput?: (e: Event & { currentTarget: HTMLTextAreaElement }) => void;
    /** Every key, also the ones the list takes: those arrive with `defaultPrevented` set. */
    onkeydown?: (e: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) => void;
    onclick?: (e: MouseEvent & { currentTarget: HTMLTextAreaElement }) => void;
    onblur?: (e: FocusEvent & { currentTarget: HTMLTextAreaElement }) => void;
    /** Any other attribute goes to the <textarea> (name, placeholder, maxlength…). */
    [key: string]: unknown;
  }

  const L = useLabels();
  let {
    value = $bindable(""),
    variables = [],
    trigger = "{",
    close = "}",
    maxSuggestions = 8,
    rows = 4,
    mono = false,
    disabled = false,
    ref = $bindable(),
    listLabel = L.templateVariables,
    class: className = "",
    oninsert,
    oninput,
    onkeydown,
    onclick,
    onblur,
    ...rest
  }: Props = $props();

  const uid = $props.id();
  const listId = `${uid}-variables`;
  const optionId = (i: number) => `${uid}-variable-${i}`;

  const fieldLabel = useFieldLabel();
  const labelledby = $derived(rest["aria-label"] || rest["aria-labelledby"] ? undefined : fieldLabel);

  let typing = $state<{ start: number; query: string } | null>(null);
  let active = $state(0);

  const matches = $derived.by(() => {
    if (!typing) return [];
    const q = typing.query.toLowerCase();
    const found = variables.filter((v) => v.name.toLowerCase().includes(q));
    found.sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)));
    return found.slice(0, maxSuggestions);
  });
  const open = $derived(matches.length > 0);
  const current = $derived(Math.min(active, Math.max(matches.length - 1, 0)));

  // The query ends at a space, at another trigger or at the closing character.
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stop = $derived(new RegExp(`\\s|${escape(trigger)}${close ? `|${escape(close)}` : ""}`));

  function detect() {
    if (!variables.length || !ref || ref.selectionStart !== ref.selectionEnd) {
      typing = null;
      return;
    }
    const found = findTrigger(value.slice(0, ref.selectionStart), [trigger], { wordStart: false, stop });
    if (!found) {
      typing = null;
      return;
    }
    if (typing?.start !== found.start) active = 0;
    typing = { start: found.start, query: found.query };
  }

  async function insert(variable: TemplateVariable) {
    if (!typing || !ref) return;
    const { start, query } = typing;
    let end = start + trigger.length + query.length;
    // "{us|}" with the closing brace already there: replace it rather than doubling it.
    if (close && value.startsWith(close, end)) end += close.length;
    const text = `${trigger}${variable.name}${close}`;
    value = value.slice(0, start) + text + value.slice(end);
    typing = null;
    oninsert?.(variable);
    await tick();
    const caret = start + text.length;
    ref.focus();
    ref.setSelectionRange(caret, caret);
    // The text changed without a keystroke: tell whoever listens to input (not only bind:value).
    ref.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function onKey(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      active = (current + step + matches.length) % matches.length;
    } else if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
      e.preventDefault();
      void insert(matches[current]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      typing = null;
    }
  }
</script>

<div class={cn("ta-template", className)}>
  <textarea
    bind:this={ref}
    bind:value
    {rows}
    {disabled}
    class={cn("ta-template-text", mono && "ta-template-text--mono")}
    spellcheck="false"
    aria-labelledby={labelledby}
    aria-autocomplete={variables.length ? "list" : undefined}
    aria-controls={open ? listId : undefined}
    aria-activedescendant={open ? optionId(current) : undefined}
    {...rest}
    onkeydown={(e) => {
      onKey(e);
      onkeydown?.(e);
    }}
    oninput={(e) => {
      detect();
      oninput?.(e);
    }}
    onclick={(e) => {
      detect();
      onclick?.(e);
    }}
    onblur={(e) => {
      typing = null;
      onblur?.(e);
    }}
  ></textarea>

  {#if open}
    <ul id={listId} class="ta-template-list" role="listbox" aria-label={listLabel}>
      {#each matches as variable, i (variable.name)}
        <!-- The textarea keeps focus: options are reached with the arrows, or clicked. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li
          id={optionId(i)}
          role="option"
          aria-selected={i === current}
          class="ta-template-option"
          onmousedown={(e) => e.preventDefault()}
          onclick={(e) => {
            e.preventDefault();
            void insert(variable);
          }}
          onmousemove={() => (active = i)}
        >
          <span class="ta-template-name">{trigger}{variable.name}{close}</span>
          {#if variable.description}<span class="ta-template-desc">{variable.description}</span>{/if}
          {#if variable.example}<span class="ta-template-example">{L.templateExample.replace("{example}", variable.example)}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .ta-template {
    position: relative;
    width: 100%;
  }

  .ta-template-text {
    display: block;
    width: 100%;
    padding: 0.5rem 0.75rem;
    font-family: inherit;
    font-size: 0.875rem;
    line-height: 1.5;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-bg));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius);
    outline: none;
    resize: vertical;
    transition: border-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out), box-shadow var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-template-text--mono {
    font-family: var(--ta-font-mono, ui-monospace, monospace);
    font-size: 0.8125rem;
  }
  .ta-template-text::placeholder {
    color: rgb(var(--ta-text-dim));
  }
  .ta-template-text:focus {
    border-color: rgb(var(--ta-accent) / 0.5);
    box-shadow: 0 0 0 2px rgb(var(--ta-accent) / 0.15);
  }
  .ta-template-text:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  /* The list opens under the field, across its width. */
  .ta-template-list {
    position: absolute;
    top: calc(100% + 0.25rem);
    left: 0;
    right: 0;
    z-index: 20;
    max-height: 16rem;
    overflow-y: auto;
    margin: 0;
    padding: 0.25rem;
    list-style: none;
    background: rgb(var(--ta-float, var(--ta-elevated)) / var(--ta-float-alpha, 1));
    -webkit-backdrop-filter: blur(var(--ta-float-blur, 0px));
    backdrop-filter: blur(var(--ta-float-blur, 0px));
    border: 1px solid rgb(var(--ta-float-edge, var(--ta-border)) / var(--ta-float-edge-alpha, 1));
    border-radius: var(--ta-radius);
    box-shadow: var(--ta-float-ring, 0 0 #0000), 0 10px 30px rgb(0 0 0 / 0.25);
  }
  .ta-template-option {
    display: grid;
    gap: 0.125rem;
    min-height: 2.25rem;
    padding: 0.375rem 0.5rem;
    border-radius: var(--ta-radius-sm);
    font-size: 0.875rem;
    color: rgb(var(--ta-text));
    cursor: pointer;
  }
  /* The active option: a tint and an accent bar, not the tint alone. */
  .ta-template-option[aria-selected="true"] {
    background: rgb(var(--ta-accent) / 0.14);
    box-shadow: inset 2px 0 0 rgb(var(--ta-accent));
  }
  .ta-template-name {
    font-family: var(--ta-font-mono, ui-monospace, monospace);
    font-weight: var(--ta-weight-strong, 600);
  }
  .ta-template-desc,
  .ta-template-example {
    font-size: var(--ta-text-xs, 0.75rem);
    color: rgb(var(--ta-text-dim));
  }
  .ta-template-example {
    font-style: italic;
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-template-text {
      transition: none;
    }
  }

  /* Touch: 16px text (no zoom on iOS), 44px field and options. */
  @media (pointer: coarse) {
    .ta-template-text {
      font-size: 1rem;
      min-height: 2.75rem;
    }
    .ta-template-option {
      min-height: 2.75rem;
    }
  }
</style>
