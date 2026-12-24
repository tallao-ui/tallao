<!--
  tallao — SwatchPicker
  Choose one colour or finish of a product from round samples.

    <SwatchPicker legend="Color" bind:value options={[
      { value: "black", label: "Black", color: "#1c1c1e" },
      { value: "sand", label: "Sand", color: "#d8cbb3", disabled: true },
    ]} />

  Native <input type="radio"> inside a <fieldset>, as RadioGroup: one Tab stop, arrows move
  between options, and it submits in a form without JavaScript.
  - Colour is never the only cue: the chosen colour's name is written next to the legend, each
    sample is named by its label, and the chosen one has a ring.
  - `soldOut` keeps an option selectable and crosses it with a line ("Sand, sold out"): a person
    can still see the product in that colour. `disabled` takes it out of reach.
  - `color` is any CSS colour or gradient; `image` a photo of a texture.
-->
<script lang="ts" module>
  export interface SwatchOption {
    value: string;
    /** Name of the colour or finish: always readable, never just the sample. */
    label: string;
    /** Any CSS colour or gradient. */
    color?: string;
    /** Photo of a texture or a finish, instead of a colour. */
    image?: string;
    /** Selectable, crossed out and announced as sold out. */
    soldOut?: boolean;
    disabled?: boolean;
  }
</script>

<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  interface Props {
    options: SwatchOption[];
    value?: string;
    /** Name of the group ("Color"). */
    legend: string;
    hideLegend?: boolean;
    name?: string;
    size?: "sm" | "md";
    disabled?: boolean;
    required?: boolean;
    soldOutLabel?: string;
    class?: string;
    onchange?: (value: string) => void;
  }

  const L = useLabels();
  let {
    options,
    value = $bindable(""),
    legend,
    hideLegend = false,
    name,
    size = "md",
    disabled = false,
    required = false,
    soldOutLabel = L.soldOut,
    class: className = "",
    onchange,
  }: Props = $props();

  const id = $props.id();
  const groupName = $derived(name ?? `ta-swatch-${id}`);
  const chosen = $derived(options.find((o) => o.value === value));
</script>

<fieldset class={cn("ta-swatch", `ta-swatch--${size}`, className)} {disabled}>
  <legend class={cn("ta-swatch-legend", hideLegend && "ta-swatch-sr")}>
    {legend}{#if chosen}<span class="ta-swatch-chosen" aria-hidden="true">{chosen.label}</span>{/if}
  </legend>
  <div class="ta-swatch-row">
    {#each options as o (o.value)}
      <label class={cn("ta-swatch-option", o.disabled && "ta-swatch-option--off")} title={o.label}>
        <input
          type="radio"
          name={groupName}
          value={o.value}
          bind:group={value}
          disabled={o.disabled}
          {required}
          onchange={() => onchange?.(o.value)}
        />
        <span
          class={cn("ta-swatch-dot", o.soldOut && "ta-swatch-dot--out")}
          style:background={o.image ? `center / cover url("${encodeURI(o.image)}")` : o.color}
          aria-hidden="true"
        ></span>
        <span class="ta-swatch-sr">{o.label}{o.soldOut ? `, ${soldOutLabel}` : ""}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .ta-swatch {
    --ta-swatch-size: 1.75rem;
    margin: 0;
    padding: 0;
    border: none;
    min-width: 0;
  }
  .ta-swatch--sm { --ta-swatch-size: 1.25rem; }

  .ta-swatch-legend {
    padding: 0;
    margin-bottom: 0.5rem;
    font-size: 0.875rem;
    font-weight: 500;
    color: rgb(var(--ta-text));
  }
  .ta-swatch-chosen {
    margin-left: 0.5rem;
    font-weight: 400;
    color: rgb(var(--ta-text-dim));
  }

  .ta-swatch-row { display: flex; flex-wrap: wrap; gap: 0.625rem; }

  .ta-swatch-option {
    position: relative;
    display: inline-grid;
    place-items: center;
    cursor: pointer;
  }
  .ta-swatch-option--off { opacity: 0.35; cursor: not-allowed; }

  /* The radio stays in place, invisible, over its sample: it takes the click and the focus. */
  .ta-swatch-option input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .ta-swatch-dot {
    position: relative;
    width: var(--ta-swatch-size);
    height: var(--ta-swatch-size);
    margin: 0.25rem;
    border-radius: 50%;
    /* An edge that shows a sample of the same colour as the page. */
    box-shadow: inset 0 0 0 1px rgb(var(--ta-text) / 0.18);
  }
  .ta-swatch-dot--out::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(
      to top right,
      transparent calc(50% - 1.5px),
      rgb(var(--ta-bg)) calc(50% - 1.5px) calc(50% + 1.5px),
      transparent calc(50% + 1.5px)
    );
  }

  input:checked + .ta-swatch-dot { outline: 2px solid rgb(var(--ta-text)); outline-offset: 2px; }
  input:focus-visible + .ta-swatch-dot { outline: 2px solid rgb(var(--ta-accent)); outline-offset: 3px; }

  .ta-swatch-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* On touch screens: each sample has a 44px target, whatever its size. */
  @media (pointer: coarse) {
    .ta-swatch-row { gap: 0; }
    .ta-swatch-option { min-width: 2.75rem; min-height: 2.75rem; }
  }
</style>
