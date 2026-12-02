<!--
  tallao — DotGlobe
  A turning sphere of dots that draws the land, with data on top: `points` (a value per place),
  `arcs` drawn as great circles that grow in and carry travelling pulses, and a `hub` the arcs
  converge on when they name no `to`. Canvas 2D with its own projection: no WebGL.

    <DotGlobe label="Members by region" hub={{ lat: 40.4, lon: -3.7, label: "Madrid" }}
      points={[{ lat: 19.4, lon: -99.1, value: 420, label: "Mexico City" }]}
      arcs={[{ from: { lat: 19.4, lon: -99.1 } }]} />

  - The land is a coarse lat/lon mask written in this file (4° cells, drawn by hand from rough
    outlines, no external dataset); `density` sets how many dots sample it.
  - With `label`, the globe is `role="img"` named by it, focusable, and turns with the arrow keys
    (Left/Right spin, Up/Down tilt, Home resets); a visually hidden list beside it gives every
    point with its value and every arc, so the data is not only in the picture. Without
    `label` it is decoration (`aria-hidden`), still draggable.
  - Drag to spin (horizontal and vertical); it keeps turning with inertia when released.
  - On the server, and when the browser gives no 2D canvas, a static dotted disc stands in.
  - Motion: it pauses off screen and in a hidden tab. Reduced motion draws one still frame (keys
    and drag still turn it, without inertia or pulses); "calm" stops the spin and the pulses but
    keeps the drag and its inertia. Colours come from `--ta-accent`, `--ta-accent-2` and
    `--ta-text-dim`, read again when the theme changes.
-->
<script lang="ts" module>
  export interface GlobeCoord {
    /** Latitude in degrees, -90 (south) to 90 (north). */
    lat: number;
    /** Longitude in degrees, -180 (west) to 180 (east). */
    lon: number;
    /** A name for the place, read in the text alternative. */
    label?: string;
  }

  export interface GlobePoint extends GlobeCoord {
    /** The figure for this place; it sizes the dot (relative to the largest). */
    value?: number;
  }

  export interface GlobeArc {
    from: GlobeCoord;
    /** Where the arc ends; without it, the `hub`. */
    to?: GlobeCoord;
  }

  /**
   * The land: 45 rows of 4° latitude (90°N at the top) by 90 columns of 4° longitude (180°W on
   * the left); `#` is land. Rasterised from coarse hand-written outlines of the continents.
   */
  const LAND = [
    "..........................................................................................",
    "...................................##.....................................................",
    "..................######################.........##.......................................",
    "...............###########..#############........#.........##......######.................",
    "......#.......######...####....#########..................#...#####################.......",
    "...####################.#####..#######...........######.##################################",
    "...####################...###...###....##......###########################################",
    "....##################...####....#............####.#####################################..",
    "...........############..#####.............##..##.##############################....##....",
    ".............##################...........######################################....#.....",
    ".............#################..............#####################################.........",
    "..............###############..............#########.####.#####################.#.........",
    "..............#############...............###...#########.####################............",
    "..............############.................#####....#######################.#.##..........",
    "...............##########..................################################...............",
    "................#######.#.................#################################...............",
    ".................####...#................##################################...............",
    "..................#####..##..............#############.#####...####.####..................",
    "....................####.................#################.....##....###...#..............",
    ".......................##.###............################.......#....###...#..............",
    "........................#######...........################...........#.....##.............",
    ".........................#######...........#..###########............##..##...............",
    ".........................########..............#########.............##.####..............",
    ".........................###########............#######...............#..###..####........",
    ".........................############...........#######.................#......###........",
    "..........................##########............#######......................##...........",
    "..........................##########............#######.##..................#####.........",
    "...........................########.............######..#.................########........",
    "...........................#######..............######..#................##########.......",
    "...........................######................####....................###########......",
    "...........................#####.................####....................##########.......",
    "...........................####................................................####.......",
    "..........................####...................................................#......#.",
    "..........................###..........................................................#..",
    "..........................##..............................................................",
    "..........................##..............................................................",
    "..........................................................................................",
    "..........................................................................................",
    "..........................................................................................",
    "............................###.......................##############################......",
    "...................###########..........################################################..",
    ".......###########################..######################################################",
    "##########################################################################################",
    "##########################################################################################",
    "##########################################################################################",
  ];

  /** Whether a latitude/longitude falls on land in the mask. */
  export function isLand(lat: number, lon: number): boolean {
    const row = Math.min(LAND.length - 1, Math.max(0, Math.floor((90 - lat) / 4)));
    const col = ((Math.floor((lon + 180) / 4) % 90) + 90) % 90;
    return LAND[row].charCodeAt(col) === 35;
  }
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { useLabels } from "$lib/i18n";
  import { DEG, canvasLoop, clamp, fibonacciSphere, latLonToVec, rgba, rotate, type CanvasFrame, type CanvasLoop } from "$lib/internal/canvas3d";
  import { prefersReducedMotion } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    /** Places with a figure, drawn as larger dots. */
    points?: GlobePoint[];
    /** Great-circle arcs, grown in and crossed by travelling pulses. */
    arcs?: GlobeArc[];
    /** The point the arcs converge on when they name no `to`. */
    hub?: GlobePoint;
    /** Spin in degrees per second (negative turns the other way). Default 8. */
    speed?: number;
    /** Tilt toward the viewer in degrees. Default 18. */
    tilt?: number;
    /** How many dots sample the land, as a multiple of the default (0.25–3). Default 1. */
    density?: number;
    /** The shape of each land dot. */
    dotShape?: "circle" | "square" | "diamond";
    /** Accessible name. With it the globe is a focusable `role="img"` with a text alternative; without it, decoration. */
    label?: string;
    /** Name of the hidden list of points (default: the "globePoints" label). */
    pointsLabel?: string;
    /** Name of the hidden list of arcs (default: the "globeArcs" label). */
    arcsLabel?: string;
    /** Help read with the globe (default: the "globeKeys" label). */
    keysHint?: string;
    /** How a value is written in the text alternative. Default: String(value). */
    format?: (value: number) => string;
    /** Drag to spin. Default true. */
    draggable?: boolean;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const {
    points = [],
    arcs = [],
    hub,
    speed = 8,
    tilt = 18,
    density = 1,
    dotShape = "circle",
    label,
    pointsLabel,
    arcsLabel,
    keysHint,
    format = (v: number) => String(v),
    draggable = true,
    class: className = "",
    ...rest
  }: Props = $props();

  const L = useLabels();
  const id = $props.id();

  /** Unit vectors of the land dots for this density. */
  const land = $derived.by(() => {
    const n = Math.round(9000 * clamp(density, 0.25, 3));
    const all = fibonacciSphere(n);
    const keep: number[] = [];
    for (let i = 0; i < n; i++) {
      const x = all[i * 3];
      const y = all[i * 3 + 1];
      const z = all[i * 3 + 2];
      const lat = Math.asin(y) / DEG;
      const lon = Math.atan2(x, z) / DEG;
      if (isLand(lat, lon)) keep.push(x, y, z);
    }
    return { vecs: new Float32Array(keep), spacing: Math.sqrt((4 * Math.PI) / n) };
  });

  const maxValue = $derived(Math.max(0, ...points.map((p) => p.value ?? 0)));
  const placeName = (c: GlobeCoord) => c.label ?? `${c.lat}°, ${c.lon}°`;

  let stage = $state<HTMLElement>();
  let canvas = $state<HTMLCanvasElement>();
  let live = $state(false);
  let loop: CanvasLoop | null = null;

  // Turn state, outside Svelte's reactivity: it changes every frame.
  let yaw = 0;
  let pitchOffset = 0;
  let velYaw = 0;
  let velPitch = 0;
  let dragging = false;

  function shape(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
    if (dotShape === "square") ctx.rect(x - r, y - r, r * 2, r * 2);
    else if (dotShape === "diamond") {
      ctx.moveTo(x, y - r * 1.3);
      ctx.lineTo(x + r * 1.3, y);
      ctx.lineTo(x, y + r * 1.3);
      ctx.lineTo(x - r * 1.3, y);
      ctx.closePath();
    } else {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
  }

  function draw(f: CanvasFrame): boolean {
    const { ctx, width, height, dt, time, colors, ambient } = f;
    const R = (Math.min(width, height) / 2) * 0.86;
    const cx = width / 2;
    const cy = height / 2;
    ctx.clearRect(0, 0, width, height);

    // Turning: ambient spin, then inertia from a drag or a key.
    if (!dragging) {
      if (ambient) yaw += speed * DEG * dt;
      yaw += velYaw * dt;
      pitchOffset = clamp(pitchOffset + velPitch * dt, -80 * DEG - tilt * DEG, 80 * DEG - tilt * DEG);
      const decay = Math.exp(-3 * dt);
      velYaw *= decay;
      velPitch *= decay;
    }
    const pitch = tilt * DEG + pitchOffset;
    const project = (v: [number, number, number]) => rotate(v[0], v[1], v[2], yaw, pitch);

    // The body of the sphere: a soft fill and a rim.
    const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.08);
    glow.addColorStop(0, rgba(colors.accent, 0.1));
    glow.addColorStop(0.92, rgba(colors.accent, 0.04));
    glow.addColorStop(1, rgba(colors.accent, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(colors.dim, 0.22);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // Land: front dots in six depth buckets (one path and one fill each).
    const { vecs, spacing } = land;
    const base = Math.max(0.6, spacing * R * 0.3);
    const buckets: number[][] = [[], [], [], [], [], []];
    for (let i = 0; i < vecs.length; i += 3) {
      const [x, y, z] = rotate(vecs[i], vecs[i + 1], vecs[i + 2], yaw, pitch);
      if (z <= 0.02) continue;
      buckets[Math.min(5, Math.floor(z * 6))].push(cx + x * R, cy - y * R);
    }
    buckets.forEach((list, b) => {
      if (!list.length) return;
      const depth = (b + 0.5) / 6;
      ctx.fillStyle = rgba(colors.accent, 0.18 + depth * 0.72);
      ctx.beginPath();
      const r = base * (0.55 + depth * 0.45);
      for (let k = 0; k < list.length; k += 2) shape(ctx, list[k], list[k + 1], r);
      ctx.fill();
    });

    // Arcs: great circles lifted off the surface, grown in one after another.
    const visible = (p: [number, number, number]) => p[2] > 0 || p[0] * p[0] + p[1] * p[1] > 1;
    let growing = false;
    arcs.forEach((arc, i) => {
      const end = arc.to ?? hub;
      if (!end) return;
      const a = latLonToVec(arc.from.lat, arc.from.lon);
      const b = latLonToVec(end.lat, end.lon);
      const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
      const omega = Math.acos(dot);
      if (omega < 1e-4) return;
      const lift = 0.06 + 0.3 * (omega / Math.PI);
      const sin = Math.sin(omega);
      const at = (t: number): [number, number, number] => {
        const wa = Math.sin((1 - t) * omega) / sin;
        const wb = Math.sin(t * omega) / sin;
        const h = 1 + lift * Math.sin(Math.PI * t);
        return project([(a[0] * wa + b[0] * wb) * h, (a[1] * wa + b[1] * wb) * h, (a[2] * wa + b[2] * wb) * h]);
      };
      const grow = ambient ? clamp((time - i * 0.25) / 1.4, 0, 1) : 1;
      if (grow < 1) growing = true;
      const steps = 40;
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = rgba(colors.accent, 0.6);
      ctx.beginPath();
      let pen = false;
      for (let s = 0; s <= steps * grow; s++) {
        const p = at(s / steps);
        if (!visible(p)) {
          pen = false;
          continue;
        }
        if (pen) ctx.lineTo(cx + p[0] * R, cy - p[1] * R);
        else ctx.moveTo(cx + p[0] * R, cy - p[1] * R);
        pen = true;
      }
      ctx.stroke();
      // A travelling pulse with a short tail, once the arc is drawn.
      if (ambient && grow >= 1) {
        const head = (time * 0.45 + i * 0.37) % 1;
        for (let k = 0; k < 4; k++) {
          const t = head - k * 0.025;
          if (t < 0) break;
          const p = at(t);
          if (!visible(p)) continue;
          ctx.fillStyle = rgba(colors.accent2, 1 - k * 0.25);
          ctx.beginPath();
          ctx.arc(cx + p[0] * R, cy - p[1] * R, 2.4 - k * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });

    // Points sized by value, then the hub with its ring.
    for (const p of points) {
      const [x, y, z] = project(latLonToVec(p.lat, p.lon));
      if (z <= 0) continue;
      const r = 2.5 + (maxValue > 0 ? 4.5 * Math.sqrt(Math.max(0, p.value ?? 0) / maxValue) : 1.5);
      ctx.fillStyle = rgba(colors.accent2, 0.25 * z);
      ctx.beginPath();
      ctx.arc(cx + x * R, cy - y * R, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(colors.accent2, 0.5 + 0.5 * z);
      ctx.beginPath();
      ctx.arc(cx + x * R, cy - y * R, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (hub) {
      const [x, y, z] = project(latLonToVec(hub.lat, hub.lon));
      if (z > 0) {
        const hx = cx + x * R;
        const hy = cy - y * R;
        const phase = ambient ? (time % 1.8) / 1.8 : 0.5;
        ctx.strokeStyle = rgba(colors.accent2, (1 - phase) * z);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(hx, hy, 5 + phase * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = rgba(colors.text, 0.95);
        ctx.beginPath();
        ctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    return dragging || growing || Math.abs(velYaw) > 0.01 || Math.abs(velPitch) > 0.01;
  }

  $effect(() => {
    if (!canvas || !stage) return;
    const c = canvas;
    const s = stage;
    const started = untrack(() => canvasLoop(c, s, draw));
    loop = started;
    live = started.ok;
    return () => {
      started.stop();
      loop = null;
    };
  });

  // Data and look changes repaint a still frame (the loop picks them up by itself when running).
  $effect(() => {
    void [points, arcs, hub, tilt, density, dotShape, land];
    untrack(() => loop?.redraw());
  });

  let lastX = 0;
  let lastY = 0;
  let lastT = 0;

  function pointerdown(e: PointerEvent) {
    if (!draggable || e.button > 0 || !stage) return;
    dragging = true;
    velYaw = velPitch = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = e.timeStamp;
    stage.setPointerCapture?.(e.pointerId);
    loop?.wake();
  }

  function pointermove(e: PointerEvent) {
    if (!dragging || !stage) return;
    const R = Math.max(40, (Math.min(stage.clientWidth, stage.clientHeight) / 2) * 0.86);
    const dx = (e.clientX - lastX) / R;
    const dy = (e.clientY - lastY) / R;
    const dtime = Math.max(1, e.timeStamp - lastT) / 1000;
    yaw += dx;
    pitchOffset = clamp(pitchOffset + dy, -80 * DEG - tilt * DEG, 80 * DEG - tilt * DEG);
    if (!prefersReducedMotion()) {
      velYaw = dx / dtime;
      velPitch = dy / dtime;
    }
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = e.timeStamp;
    loop?.wake();
    loop?.redraw();
  }

  function pointerup(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    stage?.releasePointerCapture?.(e.pointerId);
    if (prefersReducedMotion()) velYaw = velPitch = 0;
    loop?.wake();
  }

  function keydown(e: KeyboardEvent) {
    const still = prefersReducedMotion();
    const turn = (dYaw: number, dPitch: number) => {
      if (still) {
        yaw += dYaw;
        pitchOffset = clamp(pitchOffset + dPitch, -80 * DEG - tilt * DEG, 80 * DEG - tilt * DEG);
      } else {
        // An impulse that decays to about the same turn.
        velYaw += dYaw * 3;
        velPitch += dPitch * 3;
      }
      loop?.wake();
      loop?.redraw();
    };
    if (e.key === "ArrowLeft") turn(-15 * DEG, 0);
    else if (e.key === "ArrowRight") turn(15 * DEG, 0);
    else if (e.key === "ArrowUp") turn(0, -10 * DEG);
    else if (e.key === "ArrowDown") turn(0, 10 * DEG);
    else if (e.key === "Home") {
      yaw = pitchOffset = velYaw = velPitch = 0;
      loop?.redraw();
    } else return;
    e.preventDefault();
  }
</script>

<div class={cn("ta-globe", className)} data-live={live ? "" : undefined} {...rest}>
  <!-- A data picture that turns: focusable with arrow keys when named (it is not a widget role). -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_no_static_element_interactions -->
  <div
    bind:this={stage}
    class="ta-globe-stage"
    class:ta-globe-stage--drag={draggable}
    role={label ? "img" : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : "true"}
    aria-describedby={label ? `${id}-keys` : undefined}
    tabindex={label ? 0 : undefined}
    onpointerdown={pointerdown}
    onpointermove={pointermove}
    onpointerup={pointerup}
    onpointercancel={pointerup}
    onkeydown={label ? keydown : undefined}
  >
    {#if !live}<div class="ta-globe-still" aria-hidden="true"></div>{/if}
    <canvas bind:this={canvas} class="ta-globe-canvas" aria-hidden="true"></canvas>
  </div>
  {#if label}
    <p id="{id}-keys" class="ta-globe-sr">{keysHint ?? L.globeKeys}</p>
    {#if points.length || hub}
      <ul class="ta-globe-sr" aria-label={pointsLabel ?? L.globePoints}>
        {#if hub}<li>{L.globeHub.replace("{label}", placeName(hub))}{hub.value != null ? `: ${format(hub.value)}` : ""}</li>{/if}
        {#each points as p, i (i)}
          <li>{placeName(p)}{p.value != null ? `: ${format(p.value)}` : ""}</li>
        {/each}
      </ul>
    {/if}
    {#if arcs.length}
      <ul class="ta-globe-sr" aria-label={arcsLabel ?? L.globeArcs}>
        {#each arcs as a, i (i)}
          {@const end = a.to ?? hub}
          {#if end}<li>{L.globeArc.replace("{from}", placeName(a.from)).replace("{to}", placeName(end))}</li>{/if}
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .ta-globe {
    position: relative;
    width: 100%;
    max-width: 32rem;
    aspect-ratio: 1;
  }

  .ta-globe-stage {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    touch-action: pan-y;
  }

  .ta-globe-stage--drag {
    cursor: grab;
  }

  .ta-globe-stage--drag:active {
    cursor: grabbing;
  }

  .ta-globe-stage:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 4px;
  }

  .ta-globe-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  /* The server and no-canvas stand-in: a dotted disc in the accent. */
  .ta-globe-still {
    position: absolute;
    inset: 7%;
    border-radius: 50%;
    background:
      radial-gradient(circle at 35% 30%, rgb(var(--ta-accent) / 0.16), transparent 65%),
      radial-gradient(circle, rgb(var(--ta-accent) / 0.55) 1px, transparent 1.6px) 0 0 / 9px 9px;
    box-shadow: inset 0 0 0 1px rgb(var(--ta-text-dim) / 0.22);
  }

  .ta-globe-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    list-style: none;
  }

  @media (pointer: coarse) {
    .ta-globe-stage {
      min-width: 2.75rem;
      min-height: 2.75rem;
    }
  }
</style>
