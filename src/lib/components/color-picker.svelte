<!--
  tallao — ColorPicker
  A colour as a hex string (`value`, bindable: "#ff3366", or "#ff336680" with `alpha`):

    <Field label="Accent"><ColorPicker bind:value name="accent" swatches={["#ff3366", "#22d3ee"]} /></Field>

  - A saturation/brightness area, a hue slider, an optional opacity slider (`alpha`), a hex field
    and optional preset `swatches` (a string, or `{ value, label }` to name it).
  - The area and the sliders follow the WAI-ARIA APG slider pattern: each is a focusable
    `role="slider"` with its value as text. The area is one slider with two axes: Left/Right
    move saturation, Up/Down brightness, PageUp/PageDown brightness by 10, Home/End saturation to
    0/100. The hue and opacity: arrows ±1, PageUp/PageDown ±10, Home/End to the ends. Shift makes
    every arrow step 10. The pointer drags them too (pointer capture).
  - The hex field takes 3, 4, 6 or 8 digits, with or without "#": a valid value applies as it is
    typed; an invalid one is marked (`aria-invalid`) and goes back to the colour on blur.
    Swatches are toggle buttons (`aria-pressed` on the current one), named by label or hex.
  - Inside a Field the group is named by the label text alone (useFieldLabel), and the hex
    field (the first native control) takes the Field's hint and error.
  - `name` submits the hex in a plain <form> through a hidden input, also without JavaScript.
  - `inline={false}` shows a trigger button (a swatch and the hex) that opens the same panel in
    the kit's Popover (top layer, Escape and outside click close, focus returns to the trigger).
  - Same HTML on the server: the colour is drawn from `value`; dragging needs hydration.
-->
<script lang="ts" module>
  /** A preset colour: a hex string, or a hex with a name for screen readers. */
  export type ColorSwatch = string | { value: string; label?: string };

  interface Rgba {
    r: number;
    g: number;
    b: number;
    a: number;
  }

  /** "#abc", "abcd", "#aabbcc" or "#aabbcc80" → 0..255 channels and 0..1 alpha; null if invalid. */
  export function parseHexColor(input: string): Rgba | null {
    let hex = input.trim().replace(/^#/, "");
    if (!/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return null;
    if (hex.length <= 4) hex = [...hex].map((c) => c + c).join("");
    const n = (i: number) => parseInt(hex.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: hex.length === 8 ? Math.round((n(6) / 255) * 100) / 100 : 1 };
  }

  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  const byte = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, "0");

  function toHsv({ r, g, b }: Rgba) {
    const [R, G, B] = [r / 255, g / 255, b / 255];
    const max = Math.max(R, G, B);
    const d = max - Math.min(R, G, B);
    let h = 0;
    if (d) {
      if (max === R) h = 60 * (((G - B) / d) % 6);
      else if (max === G) h = 60 * ((B - R) / d + 2);
      else h = 60 * ((R - G) / d + 4);
    }
    if (h < 0) h += 360;
    return { h, s: max ? (d / max) * 100 : 0, v: max * 100 };
  }

  function toRgb(h: number, s: number, v: number) {
    const S = s / 100;
    const V = v / 100;
    const f = (n: number) => {
      const k = (n + h / 60) % 6;
      return (V - V * S * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
    };
    return { r: f(5), g: f(3), b: f(1) };
  }
</script>

<script lang="ts">
  import { untrack } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { useFieldLabel } from "$lib/internal/field";
  import { cn } from "$lib/utils";

  import Popover from "./popover.svelte";

  interface Props {
    /** The colour as hex (bindable); 6 digits, or 8 with `alpha` when it is not opaque. */
    value?: string;
    /** Shows the opacity slider and allows 8-digit hex. */
    alpha?: boolean;
    /** Preset colours under the panel. */
    swatches?: ColorSwatch[];
    /** Submits the hex in a plain <form>. */
    name?: string;
    disabled?: boolean;
    /** The panel sits in the page (default); false shows a trigger that opens it in a Popover. */
    inline?: boolean;
    /** Whether the Popover is open (bindable; only with `inline={false}`). */
    open?: boolean;
    /** Accessible name of the whole picker when it is not inside a Field. */
    ariaLabel?: string;
    areaLabel?: string;
    hueLabel?: string;
    alphaLabel?: string;
    hexLabel?: string;
    swatchesLabel?: string;
    class?: string;
    /** Every change of colour (each drag step included), with the new hex. */
    onchange?: (value: string) => void;
  }

  const L = useLabels();
  let {
    value = $bindable("#000000"),
    alpha = false,
    swatches = [],
    name,
    disabled = false,
    inline = true,
    open = $bindable(false),
    ariaLabel,
    areaLabel = L.colorArea,
    hueLabel = L.colorHue,
    alphaLabel = L.colorAlpha,
    hexLabel = L.colorHex,
    swatchesLabel = L.colorSwatches,
    class: className = "",
    onchange,
  }: Props = $props();

  const uid = $props.id();
  const fieldLabel = useFieldLabel();
  const nameId = `${uid}-name`;
  const hexTextId = `${uid}-hex-text`;

  // svelte-ignore state_referenced_locally
  const start = parseHexColor(value) ?? { r: 0, g: 0, b: 0, a: 1 };
  const startHsv = toHsv(start);
  let h = $state(startHsv.h);
  let s = $state(startHsv.s);
  let v = $state(startHsv.v);
  let a = $state(start.a);

  const rgb = $derived(toRgb(h, s, v));
  const hex = $derived(`#${byte(rgb.r)}${byte(rgb.g)}${byte(rgb.b)}${alpha && a < 1 ? byte(a * 255) : ""}`);
  const opaque = $derived(`#${byte(rgb.r)}${byte(rgb.g)}${byte(rgb.b)}`);

  /** The last hex this picker wrote, so its own writes are not read back as outside changes. */
  // svelte-ignore state_referenced_locally
  let emitted = value;

  function setFrom(rgba: Rgba) {
    const next = toHsv(rgba);
    // Grey and black have no hue (and black no saturation): keep the ones the person chose.
    if (next.s > 0 && next.v > 0) h = next.h;
    if (next.v > 0) s = next.s;
    v = next.v;
    a = alpha ? rgba.a : 1;
  }

  // A new `value` from outside moves the controls.
  $effect.pre(() => {
    const incoming = value;
    untrack(() => {
      if (incoming === emitted) return;
      const parsed = parseHexColor(incoming);
      if (parsed) setFrom(parsed);
      emitted = incoming;
    });
  });

  function commit() {
    if (hex === value) return;
    emitted = hex;
    value = hex;
    onchange?.(hex);
  }

  // —— hex field ——
  let hexText = $state(untrack(() => hex));
  let editing = $state(false);
  let invalid = $state(false);
  $effect(() => {
    const current = hex;
    if (!untrack(() => editing)) hexText = current;
  });

  function hexInput() {
    const parsed = parseHexColor(hexText);
    invalid = !parsed;
    if (!parsed) return;
    setFrom(parsed);
    commit();
  }

  function hexDone() {
    editing = false;
    invalid = false;
    hexText = hex;
  }

  // —— sliders ——
  const round = (n: number) => Math.round(n);

  function step(e: KeyboardEvent): { dx: number; dy: number; to?: "min" | "max"; axis?: "x" | "y" } | null {
    const big = e.shiftKey ? 10 : 1;
    switch (e.key) {
      case "ArrowRight": return { dx: big, dy: 0 };
      case "ArrowLeft": return { dx: -big, dy: 0 };
      case "ArrowUp": return { dx: 0, dy: big };
      case "ArrowDown": return { dx: 0, dy: -big };
      case "PageUp": return { dx: 0, dy: 10 };
      case "PageDown": return { dx: 0, dy: -10 };
      case "Home": return { dx: 0, dy: 0, to: "min" };
      case "End": return { dx: 0, dy: 0, to: "max" };
      default: return null;
    }
  }

  function areaKey(e: KeyboardEvent) {
    if (disabled) return;
    const k = step(e);
    if (!k) return;
    e.preventDefault();
    if (k.to) s = k.to === "min" ? 0 : 100;
    else {
      s = clamp(round(s) + k.dx, 0, 100);
      v = clamp(round(v) + k.dy, 0, 100);
    }
    commit();
  }

  /** A one-axis slider: the horizontal and vertical arrows both move it. */
  function linearKey(e: KeyboardEvent, get: () => number, set: (n: number) => void, max: number) {
    if (disabled) return;
    const k = step(e);
    if (!k) return;
    e.preventDefault();
    set(k.to ? (k.to === "min" ? 0 : max) : clamp(round(get()) + k.dx + k.dy, 0, max));
    commit();
  }

  /** Pointer drag on a track: captures the pointer and reports 0..1 on each axis. */
  function drag(e: PointerEvent, apply: (x: number, y: number) => void) {
    if (disabled || e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    el.focus();
    el.setPointerCapture?.(e.pointerId);
    const move = (ev: PointerEvent) => {
      const box = el.getBoundingClientRect();
      apply(
        box.width ? clamp((ev.clientX - box.left) / box.width, 0, 1) : 0,
        box.height ? clamp((ev.clientY - box.top) / box.height, 0, 1) : 0
      );
      commit();
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    move(e);
  }

  // Inside a Field (a <label>), a click on a slider must not be passed on to the hex field.
  const keepClick = (e: Event) => e.preventDefault();

  const swatchList = $derived(
    swatches
      .map((sw) => (typeof sw === "string" ? { value: sw, label: undefined } : sw))
      .map((sw) => ({ ...sw, parsed: parseHexColor(sw.value) }))
      .filter((sw): sw is { value: string; label: string | undefined; parsed: Rgba } => !!sw.parsed)
  );
  const sameColor = (p: Rgba) => byte(p.r) + byte(p.g) + byte(p.b) === hex.slice(1, 7) && (!alpha || Math.abs(p.a - a) < 0.01);

  function pickSwatch(p: Rgba) {
    if (disabled) return;
    setFrom(p);
    commit();
  }

  const groupName = $derived(fieldLabel ? undefined : (ariaLabel ?? L.colorPicker));
</script>

{#snippet panel()}
  <div
    class="ta-color-area"
    style:--ta-color-hue={`hsl(${h} 100% 50%)`}
    style:--ta-color-current={opaque}
    role="slider"
    tabindex={disabled ? -1 : 0}
    aria-label={areaLabel}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={round(s)}
    aria-valuetext={L.colorAreaValue.replace("{s}", String(round(s))).replace("{v}", String(round(v)))}
    aria-disabled={disabled || undefined}
    onkeydown={areaKey}
    onpointerdown={(e) => drag(e, (x, y) => { s = x * 100; v = (1 - y) * 100; })}
    onclick={keepClick}
  >
    <span class="ta-color-thumb" style:left={`${s}%`} style:top={`${100 - v}%`}></span>
  </div>

  <div
    class="ta-color-track ta-color-hue"
    role="slider"
    tabindex={disabled ? -1 : 0}
    aria-label={hueLabel}
    aria-orientation="horizontal"
    aria-valuemin={0}
    aria-valuemax={360}
    aria-valuenow={round(h)}
    aria-valuetext={`${round(h)}°`}
    aria-disabled={disabled || undefined}
    onkeydown={(e) => linearKey(e, () => h, (n) => (h = n), 360)}
    onpointerdown={(e) => drag(e, (x) => (h = x * 360))}
    onclick={keepClick}
  >
    <span class="ta-color-thumb" style:left={`${(h / 360) * 100}%`} style:--ta-color-current={`hsl(${h} 100% 50%)`}></span>
  </div>

  {#if alpha}
    <div
      class="ta-color-track ta-color-alpha"
      style:--ta-color-current={opaque}
      role="slider"
      tabindex={disabled ? -1 : 0}
      aria-label={alphaLabel}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={round(a * 100)}
      aria-valuetext={`${round(a * 100)}%`}
      aria-disabled={disabled || undefined}
      onkeydown={(e) => linearKey(e, () => a * 100, (n) => (a = n / 100), 100)}
      onpointerdown={(e) => drag(e, (x) => (a = Math.round(x * 100) / 100))}
      onclick={keepClick}
    >
      <span class="ta-color-thumb" style:left={`${a * 100}%`}></span>
    </div>
  {/if}

  <div class="ta-color-row">
    <span class="ta-color-preview" style:--ta-color-current={hex} aria-hidden="true"></span>
    <input
      class="ta-color-hex"
      type="text"
      spellcheck="false"
      autocomplete="off"
      maxlength={alpha ? 9 : 7}
      aria-label={hexLabel}
      aria-invalid={invalid || undefined}
      {disabled}
      bind:value={hexText}
      onfocus={() => (editing = true)}
      oninput={hexInput}
      onblur={hexDone}
      onkeydown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          hexDone();
        }
      }}
    />
  </div>

  {#if swatchList.length}
    <div class="ta-color-swatches" role="group" aria-label={swatchesLabel}>
      {#each swatchList as sw, i (i)}
        <button
          type="button"
          class="ta-color-swatch"
          style:--ta-color-current={sw.value.startsWith("#") ? sw.value : `#${sw.value}`}
          aria-label={sw.label ?? sw.value}
          aria-pressed={sameColor(sw.parsed)}
          {disabled}
          onclick={() => pickSwatch(sw.parsed)}
        ></button>
      {/each}
    </div>
  {/if}
{/snippet}

<div
  class={cn("ta-color", !inline && "ta-color--popover", disabled && "ta-color--off", className)}
  role="group"
  aria-labelledby={fieldLabel}
  aria-label={groupName}
>
  {#if inline}
    <div class="ta-color-panel">{@render panel()}</div>
  {:else}
    <span id={nameId} hidden>{groupName}</span>
    <Popover bind:open ariaLabel={groupName ?? L.colorPicker} class="ta-color-popover">
      {#snippet trigger(props)}
        <button
          type="button"
          class="ta-color-trigger"
          {...props}
          {disabled}
          aria-labelledby={`${fieldLabel ?? nameId} ${hexTextId}`}
        >
          <span class="ta-color-preview" style:--ta-color-current={hex} aria-hidden="true"></span>
          <span id={hexTextId} class="ta-color-trigger-text">{hex}</span>
        </button>
      {/snippet}
      <div class="ta-color-panel">{@render panel()}</div>
    </Popover>
  {/if}
  {#if name}<input type="hidden" {name} value={hex} />{/if}
</div>

<style>
  .ta-color {
    display: inline-flex;
    flex-direction: column;
    min-width: 0;
  }
  .ta-color--off {
    opacity: 0.5;
  }
  .ta-color-panel {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    width: 15rem;
    max-width: 100%;
  }

  /* Saturation left to right, brightness bottom to top, over the pure hue. */
  .ta-color-area {
    position: relative;
    aspect-ratio: 4 / 3;
    border-radius: var(--ta-radius);
    background:
      linear-gradient(to top, rgb(0 0 0), rgb(0 0 0 / 0)),
      linear-gradient(to right, rgb(255 255 255), var(--ta-color-hue));
    cursor: crosshair;
    touch-action: none;
    outline: none;
  }

  .ta-color-track {
    position: relative;
    height: 0.75rem;
    border-radius: 999px;
    cursor: pointer;
    touch-action: none;
    outline: none;
  }
  .ta-color-hue {
    background: linear-gradient(
      to right,
      hsl(0 100% 50%),
      hsl(60 100% 50%),
      hsl(120 100% 50%),
      hsl(180 100% 50%),
      hsl(240 100% 50%),
      hsl(300 100% 50%),
      hsl(360 100% 50%)
    );
  }
  /* Opacity over a checkerboard, so transparency shows. */
  .ta-color-alpha,
  .ta-color-preview,
  .ta-color-swatch {
    background:
      linear-gradient(var(--ta-color-current), var(--ta-color-current)),
      repeating-conic-gradient(rgb(var(--ta-elevated)) 0 25%, rgb(var(--ta-surface)) 0 50%) 0 0 / 0.5rem 0.5rem;
  }
  .ta-color-alpha {
    background:
      linear-gradient(to right, transparent, var(--ta-color-current)),
      repeating-conic-gradient(rgb(var(--ta-elevated)) 0 25%, rgb(var(--ta-surface)) 0 50%) 0 0 / 0.5rem 0.5rem;
  }

  .ta-color-thumb {
    position: absolute;
    top: 50%;
    width: 1rem;
    height: 1rem;
    border: 2px solid rgb(255 255 255);
    border-radius: 50%;
    background: var(--ta-color-current);
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.5), 0 1px 4px rgb(0 0 0 / 0.4);
    transform: translate(-50%, -50%);
    pointer-events: none;
    transition: box-shadow var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out),
      scale var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-color-area:focus-visible .ta-color-thumb,
  .ta-color-track:focus-visible .ta-color-thumb {
    scale: 1.15;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.5), 0 0 0 4px rgb(var(--ta-accent) / 0.55);
  }
  .ta-color-area:focus-visible,
  .ta-color-track:focus-visible {
    outline: 2px solid rgb(var(--ta-accent) / 0.6);
    outline-offset: 2px;
  }
  .ta-color--off .ta-color-area,
  .ta-color--off .ta-color-track {
    cursor: not-allowed;
  }

  .ta-color-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .ta-color-preview {
    flex: none;
    width: 2rem;
    height: 2rem;
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-sm);
  }
  .ta-color-hex {
    flex: 1;
    min-width: 0;
    padding: 0.375rem 0.625rem;
    font-family: var(--ta-font-mono, ui-monospace, monospace);
    font-size: 0.875rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-bg));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius);
    outline: none;
    transition: border-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-color-hex:focus {
    border-color: rgb(var(--ta-accent) / 0.5);
    box-shadow: 0 0 0 2px rgb(var(--ta-accent) / 0.15);
  }
  .ta-color-hex[aria-invalid="true"] {
    border-color: rgb(var(--ta-danger));
    border-style: dashed;
  }

  .ta-color-swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }
  .ta-color-swatch {
    position: relative;
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-sm);
    cursor: pointer;
    transition: transform var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-color-swatch:hover:not(:disabled) {
    transform: scale(1.1);
  }
  /* The current swatch: a ring and a check mark, never the colour alone. */
  .ta-color-swatch[aria-pressed="true"] {
    box-shadow: 0 0 0 2px rgb(var(--ta-bg)), 0 0 0 4px rgb(var(--ta-accent));
  }
  .ta-color-swatch[aria-pressed="true"]::before {
    content: "";
    position: absolute;
    inset: 30% 25% 40% 30%;
    border: solid rgb(255 255 255);
    border-width: 0 0 2px 2px;
    filter: drop-shadow(0 0 1px rgb(0 0 0));
    transform: rotate(-45deg);
  }
  .ta-color-swatch:focus-visible {
    outline: 2px solid rgb(var(--ta-accent) / 0.6);
    outline-offset: 2px;
  }
  .ta-color-swatch:disabled {
    cursor: not-allowed;
  }

  .ta-color-trigger {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.625rem 0.25rem 0.25rem;
    font: inherit;
    font-family: var(--ta-font-mono, ui-monospace, monospace);
    font-size: 0.875rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-bg));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius);
    cursor: pointer;
    transition: border-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-color-trigger .ta-color-preview {
    width: 1.5rem;
    height: 1.5rem;
  }
  .ta-color-trigger:hover:not(:disabled),
  .ta-color-trigger[aria-expanded="true"] {
    border-color: rgb(var(--ta-accent) / 0.5);
  }
  .ta-color-trigger:focus-visible {
    outline: 2px solid rgb(var(--ta-accent) / 0.6);
    outline-offset: 1px;
  }
  .ta-color-trigger:disabled {
    cursor: not-allowed;
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-color-thumb,
    .ta-color-hex,
    .ta-color-swatch,
    .ta-color-trigger {
      transition: none;
    }
    .ta-color-swatch:hover:not(:disabled) {
      transform: none;
    }
  }

  /* Touch: the tracks, swatches, field and trigger reach 44px. */
  @media (pointer: coarse) {
    .ta-color-track {
      height: 2.75rem;
      border-radius: var(--ta-radius);
    }
    .ta-color-thumb {
      width: 1.5rem;
      height: 1.5rem;
    }
    .ta-color-swatch {
      width: 2.75rem;
      height: 2.75rem;
    }
    .ta-color-hex {
      min-height: 2.75rem;
      font-size: 1rem;
    }
    .ta-color-trigger {
      min-height: 2.75rem;
    }
  }
</style>
