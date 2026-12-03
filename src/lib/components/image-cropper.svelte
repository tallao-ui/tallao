<!--
  tallao — ImageCropper
  Crops an image to a square (or any `aspect`) and exports it at a fixed pixel size: an avatar,
  an emoji, a thumbnail. The image moves inside a fixed frame and always covers it (the pan is
  clamped, the zoom goes from 1 to 8); what the frame shows is what `crop()` returns.

    <ImageCropper bind:this={cropper} src={objectUrl} outputSize={128} round />

  - Pointer: drag pans (the pointer is captured on the frame); the wheel zooms around the cursor.
  - Keyboard: the frame is focusable (`role="application"`, named by `label` and described by
    `instructions`). Arrow keys pan (Shift for bigger steps), `+` / `-` zoom, `0` resets.
    The zoom Slider below and the Reset button do the same by other means.
  - Output: `await cropper.crop()` (an exported function, reached with `bind:this`) draws the
    framed part on a canvas made in that call, `outputSize` px wide and `outputSize / aspect`
    high, and resolves `{ blob, dataUrl, width, height }`, or `null` with no image loaded (or a
    cross-origin image that taints the canvas). `oncrop` receives every result it produces. A
    JPEG has no transparency: its background is white.
  - `round` only draws a circular mask over the frame; the output stays rectangular.
  - On the server: the frame and the image render with their starting position; no canvas, no
    listener. Without `src` the frame is empty and shows `emptyLabel`.
-->
<script lang="ts" module>
  /** What `crop()` resolves and `oncrop` receives. */
  export interface ImageCropResult {
    blob: Blob;
    dataUrl: string;
    width: number;
    height: number;
  }

  /** The formats `crop()` can encode. */
  export type ImageCropperType = "image/png" | "image/webp" | "image/jpeg";
</script>

<script lang="ts">
  import Slider from "./slider.svelte";
  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  const MIN_ZOOM = 1;
  const MAX_ZOOM = 8;
  /** Arrow-key step, as a fraction of the frame's width (Shift: the big one). */
  const STEP = 0.02;
  const BIG_STEP = 0.1;
  const ZOOM_STEP = 0.25;

  interface Props {
    /** The source image: an object URL or a data URL. `null` shows an empty frame. */
    src: string | null;
    /** Width / height of the frame and of the output (1 is a square). */
    aspect?: number;
    /** Width of the output in px; the height follows `aspect`. */
    outputSize?: number;
    /** Format of the output. */
    type?: ImageCropperType;
    /** Encoder quality between 0 and 1, for `image/webp` and `image/jpeg`. */
    quality?: number;
    /** Draws a circular mask over the frame (an avatar preview); the output stays rectangular. */
    round?: boolean;
    /** Zoom, 1 (the image just covers the frame) to 8. */
    zoom?: number;
    /** No dragging, zooming or keys; `crop()` still works. */
    disabled?: boolean;
    /** Accessible name of the frame. */
    label?: string;
    /** How to move and zoom, under the frame (and its accessible description). */
    instructions?: string;
    /** Label of the zoom slider. */
    zoomLabel?: string;
    /** How the zoom is shown and read out. */
    zoomText?: (zoom: number) => string;
    /** Text of the Reset button. */
    resetLabel?: string;
    /** What the frame says with no `src`. */
    emptyLabel?: string;
    class?: string;
    /** Called with every result `crop()` produces. */
    oncrop?: (result: ImageCropResult) => void;
    /** Any other attribute (id, style, data-*…) goes to the root <div>. */
    [key: string]: unknown;
  }

  const L = useLabels();
  let {
    src,
    aspect = 1,
    outputSize = 128,
    type = "image/png",
    quality,
    round = false,
    zoom = $bindable(1),
    disabled = false,
    label = L.cropArea,
    instructions = L.cropInstructions,
    zoomLabel = L.zoom,
    zoomText = (z: number) => L.zoomValue.replace("{n}", String(Math.round(z * 100))),
    resetLabel = L.reset,
    emptyLabel = L.noImage,
    class: className = "",
    oncrop,
    ...rest
  }: Props = $props();

  const id = $props.id();
  let frame: HTMLElement | undefined = $state();
  let img: HTMLImageElement | undefined = $state();
  /** The image's natural size, known once it loads. */
  let natural = $state({ w: 0, h: 0 });
  /** The point of the image (0–1 on each axis) at the centre of the frame. */
  let center = $state({ x: 0.5, y: 0.5 });
  let drag: { x: number; y: number; cx: number; cy: number } | null = $state(null);
  let loadedSrc: string | null = null;

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const ratio = $derived(Number.isFinite(aspect) && aspect > 0 ? aspect : 1);
  const z = $derived(clamp(Number.isFinite(zoom) ? zoom : 1, MIN_ZOOM, MAX_ZOOM));
  /** Frame height, in units of its width. */
  const fh = $derived(1 / ratio);
  /** Size of the shown image in frame-width units: it covers the frame at zoom 1. */
  const size = $derived.by(() => {
    const w = natural.w || ratio;
    const h = natural.h || 1;
    const cover = Math.max(1 / w, fh / h);
    return { w: z * cover * w, h: z * cover * h };
  });

  /** A centre that keeps the image covering the frame. */
  function bounded(x: number, y: number) {
    const hx = 0.5 / size.w;
    const hy = fh / 2 / size.h;
    return { x: clamp(x, hx, 1 - hx), y: clamp(y, hy, 1 - hy) };
  }
  const pos = $derived(bounded(center.x, center.y));
  const left = $derived(0.5 - pos.x * size.w);
  const top = $derived(fh / 2 - pos.y * size.h);
  const pct = (n: number) => `${Math.round(n * 1e4) / 100}%`;

  const ready = $derived(!!src && !disabled);

  /** Moves the image by (dx, dy) frame-width units. */
  function pan(dx: number, dy: number) {
    center = bounded(pos.x - dx / size.w, pos.y - dy / size.h);
  }

  /** Zooms to `next`, keeping the image point under (px, py) (frame units from its top left) in place. */
  function zoomTo(next: number, px = 0.5, py = fh / 2) {
    const nz = clamp(next, MIN_ZOOM, MAX_ZOOM);
    if (nz === z) return;
    const ux = (px - 0.5) / size.w + pos.x;
    const uy = (py - fh / 2) / size.h + pos.y;
    const k = nz / z;
    const nw = size.w * k;
    const nh = size.h * k;
    zoom = nz;
    const hx = 0.5 / nw;
    const hy = fh / 2 / nh;
    center = { x: clamp(ux - (px - 0.5) / nw, hx, 1 - hx), y: clamp(uy - (py - fh / 2) / nh, hy, 1 - hy) };
  }

  function reset() {
    zoom = 1;
    center = { x: 0.5, y: 0.5 };
  }

  function onLoad() {
    if (!img) return;
    natural = { w: img.naturalWidth, h: img.naturalHeight };
    if (loadedSrc !== null && loadedSrc !== src) zoom = 1;
    center = { x: 0.5, y: 0.5 };
    loadedSrc = src;
  }

  // An image already loaded before hydration fires no load event of its own.
  $effect(() => {
    if (img?.complete && img.naturalWidth && !natural.w) onLoad();
  });

  function onKey(e: KeyboardEvent) {
    if (!ready) return;
    const step = e.shiftKey ? BIG_STEP : STEP;
    if (e.key === "ArrowLeft") pan(-step, 0);
    else if (e.key === "ArrowRight") pan(step, 0);
    else if (e.key === "ArrowUp") pan(0, -step);
    else if (e.key === "ArrowDown") pan(0, step);
    else if (e.key === "+" || e.key === "=") zoomTo(z + ZOOM_STEP);
    else if (e.key === "-" || e.key === "_") zoomTo(z - ZOOM_STEP);
    else if (e.key === "0") reset();
    else return;
    e.preventDefault();
  }

  function onPointerDown(e: PointerEvent) {
    if (!ready || e.button !== 0) return;
    frame?.setPointerCapture?.(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, cx: pos.x, cy: pos.y };
  }

  function onPointerMove(e: PointerEvent) {
    if (!drag || !frame) return;
    const width = frame.getBoundingClientRect().width;
    if (!width) return;
    center = bounded(drag.cx - (e.clientX - drag.x) / width / size.w, drag.cy - (e.clientY - drag.y) / width / size.h);
  }

  function endDrag(e: PointerEvent) {
    if (!drag) return;
    drag = null;
    if (frame?.hasPointerCapture?.(e.pointerId)) frame.releasePointerCapture(e.pointerId);
  }

  // The wheel listener must not be passive: it zooms instead of scrolling the page.
  $effect(() => {
    const el = frame;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!ready || !e.deltaY) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = r.width ? (e.clientX - r.left) / r.width : 0.5;
      const py = r.width ? (e.clientY - r.top) / r.width : fh / 2;
      zoomTo(z * Math.exp(-e.deltaY * 0.002), px, py);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  /**
   * Draws what the frame shows at `outputSize` and encodes it as `type`. Resolves `null` with
   * no image loaded, or when the browser cannot read the image back (a cross-origin `src`).
   */
  export async function crop(): Promise<ImageCropResult | null> {
    if (!src || !img || !img.naturalWidth || !img.naturalHeight) return null;
    const width = Math.max(1, Math.round(outputSize));
    const height = Math.max(1, Math.round(outputSize / ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    // Natural pixels per frame-width unit, and the frame's rectangle in the image.
    const perUnit = img.naturalWidth / size.w;
    const sx = Math.max(0, -left * perUnit);
    const sy = Math.max(0, -top * perUnit);
    const sw = perUnit;
    const sh = fh * perUnit;
    if (type === "image/jpeg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
      if (!blob) return null;
      const result: ImageCropResult = { blob, dataUrl: canvas.toDataURL(type, quality), width, height };
      oncrop?.(result);
      return result;
    } catch {
      return null;
    }
  }
</script>

<div {...rest} class={cn("ta-image-cropper", disabled && "ta-image-cropper--off", className)}>
  <!-- A 2D move-and-zoom surface has no APG pattern: `application` hands it the keys, as GameMap does. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={frame}
    class={cn("ta-image-cropper-frame", drag && "ta-image-cropper-frame--dragging", round && "ta-image-cropper-frame--round")}
    style:aspect-ratio={String(ratio)}
    role="application"
    tabindex={ready ? 0 : -1}
    aria-label={label}
    aria-describedby={`${id}-hint`}
    aria-disabled={ready ? undefined : "true"}
    onkeydown={onKey}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={endDrag}
    onpointercancel={endDrag}
    onlostpointercapture={endDrag}
    ondragstart={(e) => e.preventDefault()}
  >
    {#if src}
      <img
        bind:this={img}
        class="ta-image-cropper-image"
        {src}
        alt=""
        draggable="false"
        style:left={pct(left)}
        style:top={pct(top * ratio)}
        style:width={pct(size.w)}
        style:height={pct(size.h * ratio)}
        onload={onLoad}
      />
    {:else}
      <span class="ta-image-cropper-empty">{emptyLabel}</span>
    {/if}
    {#if round}<span class="ta-image-cropper-mask" aria-hidden="true"></span>{/if}
  </div>
  <p id={`${id}-hint`} class="ta-image-cropper-hint">{instructions}</p>
  <div class="ta-image-cropper-controls">
    <Slider
      class="ta-image-cropper-zoom"
      bind:value={zoom}
      min={MIN_ZOOM}
      max={MAX_ZOOM}
      step={0.01}
      label={zoomLabel}
      valueText={zoomText}
      disabled={!ready}
    />
    <button type="button" class="ta-image-cropper-reset" disabled={!ready} onclick={reset}>{resetLabel}</button>
  </div>
</div>

<style>
  .ta-image-cropper {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: 100%;
    max-width: var(--ta-image-cropper-size, 16rem);
  }
  .ta-image-cropper--off { opacity: 0.6; }

  /* A checkerboard behind transparent images, from the surface tokens. */
  .ta-image-cropper-frame {
    position: relative;
    width: 100%;
    overflow: hidden;
    background-color: rgb(var(--ta-surface));
    background-image: conic-gradient(
      rgb(var(--ta-elevated)) 0 25%,
      transparent 0 50%,
      rgb(var(--ta-elevated)) 0 75%,
      transparent 0
    );
    background-size: 1rem 1rem;
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-lg);
    cursor: grab;
    touch-action: none; /* dragging moves the image in both directions */
    user-select: none;
    -webkit-user-select: none;
    outline: none;
  }
  .ta-image-cropper-frame:focus-visible { box-shadow: 0 0 0 2px rgb(var(--ta-accent) / 0.6); }
  .ta-image-cropper-frame--dragging { cursor: grabbing; }
  .ta-image-cropper-frame[aria-disabled="true"] { cursor: default; }

  .ta-image-cropper-image {
    position: absolute;
    display: block;
    max-width: none;
    max-height: none;
    pointer-events: none;
    -webkit-user-drag: none;
  }

  .ta-image-cropper-empty {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    font-size: 0.8125rem;
    text-align: center;
    color: rgb(var(--ta-text-dim));
    background: rgb(var(--ta-surface) / 0.7);
  }

  /* The circle shows what an avatar would crop; the corners are dimmed, not cut. */
  .ta-image-cropper-mask {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    box-shadow: 0 0 0 100vmax rgb(var(--ta-bg) / 0.6);
    outline: 1px solid rgb(var(--ta-text) / 0.5);
    pointer-events: none;
  }

  .ta-image-cropper-hint { margin: 0; font-size: var(--ta-text-xs, 0.75rem); color: rgb(var(--ta-text-dim)); }

  .ta-image-cropper-controls { display: flex; align-items: flex-end; gap: 0.75rem; }
  .ta-image-cropper-controls :global(.ta-image-cropper-zoom) { flex: 1; }

  .ta-image-cropper-reset {
    flex: none;
    padding: 0.3rem 0.75rem;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 500;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-surface));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .ta-image-cropper-reset:hover:not(:disabled) { background: rgb(var(--ta-elevated)); }
  .ta-image-cropper-reset:focus-visible { outline: 2px solid rgb(var(--ta-accent) / 0.6); outline-offset: 2px; }
  .ta-image-cropper-reset:disabled { opacity: 0.5; cursor: not-allowed; }

  @media (pointer: coarse) {
    .ta-image-cropper-reset { min-height: 2.75rem; }
  }
</style>
