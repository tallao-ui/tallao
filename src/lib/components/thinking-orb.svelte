<!--
  tallao — ThinkingOrb
  A sphere of dots that breathes and turns: the presence of an assistant. Its `state` changes
  how it moves: idle (a slow breath), thinking (faster, swirling bands), speaking (the dots
  ripple with `level`, an audio level from 0 to 1 the app feeds it) and listening (it draws in
  and leans toward the pointer). It wakes toward the pointer: it turns and brightens as the
  pointer comes near.

    <ThinkingOrb state={speaking ? "speaking" : "idle"} level={audioLevel} status="Reading your server" />

  - Decorative: the drawing is `aria-hidden`. `status` (a text) or `announce` (the state's own
    words) adds a visually hidden polite live region (`role="status"`) for screen readers.
  - Canvas 2D with its own 3D projection. On the server, and with no 2D canvas, a static glowing
    dotted disc stands in.
  - Motion: it pauses off screen and in a hidden tab. Reduced motion draws one still frame (the
    level still shapes it). "calm" stops the breath and the turn; the lean toward the pointer
    and the speaking ripple, which answer someone, still move. Colours come from `--ta-accent`
    and `--ta-accent-2`, read again when the theme changes.
-->
<script lang="ts" module>
  export type OrbState = "idle" | "thinking" | "speaking" | "listening";
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { useLabels } from "$lib/i18n";
  import { canvasLoop, clamp, fibonacciSphere, mix, rgba, rotate, type CanvasFrame, type CanvasLoop } from "$lib/internal/canvas3d";
  import { prefersReducedMotion } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    /** What the assistant is doing. Default "idle". */
    state?: OrbState;
    /** Audio level, 0 to 1, that drives the ripple while speaking. */
    level?: number;
    /** Side of the orb in CSS pixels. Default 160. */
    size?: number;
    /** How many dots. Default 720. */
    dots?: number;
    /** Text for screen readers in a polite live region (it is not shown). */
    status?: string;
    /** Without `status`, announce the state in its own words ("Thinking"). Default false. */
    announce?: boolean;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const {
    state: orbState = "idle",
    level = 0,
    size = 160,
    dots = 720,
    status,
    announce = false,
    class: className = "",
    ...rest
  }: Props = $props();

  const L = useLabels();
  const stateText = $derived(
    ({ idle: L.orbIdle, thinking: L.orbThinking, speaking: L.orbSpeaking, listening: L.orbListening } as const)[orbState] ?? L.orbIdle
  );
  const spoken = $derived(status ?? (announce ? stateText : undefined));

  const sphere = $derived(fibonacciSphere(clamp(Math.round(dots), 60, 3000)));

  let root = $state<HTMLElement>();
  let canvas = $state<HTMLCanvasElement>();
  let live = $state(false);
  let loop: CanvasLoop | null = null;

  /** Per-state targets the drawing eases toward, so changes of state blend. */
  const TARGET: Record<OrbState, { spin: number; breath: number; swirl: number; ripple: number; hue: number; pull: number }> = {
    idle: { spin: 0.25, breath: 0.035, swirl: 0, ripple: 0, hue: 0, pull: 1 },
    thinking: { spin: 1.1, breath: 0.02, swirl: 0.11, ripple: 0, hue: 0.45, pull: 1 },
    speaking: { spin: 0.45, breath: 0.015, swirl: 0, ripple: 1, hue: 0.85, pull: 1 },
    listening: { spin: 0.3, breath: 0.03, swirl: 0, ripple: 0, hue: 0.2, pull: 0.9 },
  };
  const cur = { spin: 0.25, breath: 0.035, swirl: 0, ripple: 0, hue: 0, pull: 1 };
  let spin = 0;
  let phase = 0;
  let ripplePhase = 0;
  let shown = 0;
  let leanX = 0;
  let leanY = 0;
  let targetX = 0;
  let targetY = 0;
  let energy = 0;
  let targetEnergy = 0;
  let primed = false;

  function draw(f: CanvasFrame): boolean {
    const { ctx, width, height, dt, colors, ambient, level: motionLevel } = f;
    const still = motionLevel === "reduce";
    const t = TARGET[orbState] ?? TARGET.idle;
    const ease = still || !primed ? 1 : 1 - Math.exp(-4 * dt);
    primed = true;
    for (const k of Object.keys(cur) as (keyof typeof cur)[]) cur[k] += (t[k] - cur[k]) * ease;

    if (ambient) {
      spin += cur.spin * dt;
      phase += dt;
    }
    const speaking = orbState === "speaking";
    if (ambient || speaking) ripplePhase += dt * 9;
    const lvl = clamp(level, 0, 1);
    shown += (lvl - shown) * (still ? 1 : 1 - Math.exp(-14 * dt));
    const leanEase = still ? 0 : 1 - Math.exp(-5 * dt);
    leanX += (targetX - leanX) * leanEase;
    leanY += (targetY - leanY) * leanEase;
    energy += (targetEnergy - energy) * (still ? 0 : 1 - Math.exp(-3 * dt));

    const cx = width / 2;
    const cy = height / 2;
    const R = Math.min(width, height) * 0.34;
    ctx.clearRect(0, 0, width, height);

    const tone = mix(colors.accent, colors.accent2, clamp(cur.hue + (orbState === "thinking" ? 0.25 * Math.sin(phase * 2) : 0), 0, 1));
    const halo = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.45);
    halo.addColorStop(0, rgba(tone, 0.16 + 0.14 * energy + 0.2 * shown * cur.ripple));
    halo.addColorStop(1, rgba(tone, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    const breath = 1 + cur.breath * Math.sin(phase * 1.3);
    const yaw = spin + leanX * 0.6;
    const pitch = 0.3 + leanY * 0.5;
    const n = sphere.length / 3;
    const buckets: number[][] = [[], [], [], [], []];
    for (let i = 0; i < n; i++) {
      const x = sphere[i * 3];
      const y = sphere[i * 3 + 1];
      const z = sphere[i * 3 + 2];
      let r = breath * cur.pull;
      if (cur.swirl) r += cur.swirl * Math.sin(y * 7 + phase * 4) * Math.cos(Math.atan2(x, z) * 3 - phase * 2);
      if (cur.ripple) r += cur.ripple * shown * 0.22 * Math.sin(Math.acos(clamp(z, -1, 1)) * 9 - ripplePhase) * (0.4 + 0.6 * shown);
      if (orbState === "listening") r -= 0.04 * Math.max(0, Math.sin(phase * 3 - y * 5));
      const [px, py, pz] = rotate(x * r, y * r, z * r, yaw, pitch);
      const persp = 3 / (3 - pz);
      const depth = clamp((pz / Math.max(0.5, r) + 1) / 2, 0, 0.999);
      buckets[Math.floor(depth * 5)].push(cx + px * R * persp, cy - py * R * persp, persp);
    }
    buckets.forEach((list, b) => {
      if (!list.length) return;
      const depth = (b + 0.5) / 5;
      ctx.fillStyle = rgba(b >= 3 ? mix(tone, colors.text, 0.25 * energy) : tone, 0.12 + depth * 0.7 + energy * 0.15);
      ctx.beginPath();
      for (let k = 0; k < list.length; k += 3) {
        const s = (0.7 + depth * 1.1) * list[k + 2] * (R / 55);
        ctx.moveTo(list[k] + s, list[k + 1]);
        ctx.arc(list[k], list[k + 1], s, 0, Math.PI * 2);
      }
      ctx.fill();
    });

    return (
      Math.abs(targetX - leanX) > 0.002 ||
      Math.abs(targetY - leanY) > 0.002 ||
      Math.abs(targetEnergy - energy) > 0.01 ||
      (speaking && (shown > 0.01 || Math.abs(lvl - shown) > 0.005))
    );
  }

  $effect(() => {
    if (!canvas || !root) return;
    const c = canvas;
    const box = root;
    const started = untrack(() => canvasLoop(c, box, draw));
    loop = started;
    live = started.ok;
    if (!started.ok) return () => (loop = null);
    // Wake toward the pointer anywhere on the page: lean and brighten as it comes near.
    const move = (e: PointerEvent) => {
      if (prefersReducedMotion()) return;
      const r = box.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const reach = Math.max(r.width, 120) * 2.5;
      targetX = clamp(dx / reach, -1, 1);
      targetY = clamp(dy / reach, -1, 1);
      targetEnergy = clamp(1 - Math.hypot(dx, dy) / reach, 0, 1);
      started.wake(900);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      started.stop();
      loop = null;
    };
  });

  // A new state, level or dot count: repaint a still frame, or run frames while it answers.
  $effect(() => {
    void [orbState, level, sphere];
    untrack(() => {
      loop?.wake(orbState === "speaking" ? 400 : 1500);
      loop?.redraw();
    });
  });
</script>

<div class={cn("ta-orb", className)} style:--ta-orb-size="{size}px" data-state={orbState} data-live={live ? "" : undefined} {...rest}>
  <div bind:this={root} class="ta-orb-stage" aria-hidden="true">
    {#if !live}<div class="ta-orb-still"></div>{/if}
    <canvas bind:this={canvas} class="ta-orb-canvas"></canvas>
  </div>
  {#if spoken !== undefined}<p class="ta-orb-sr" role="status">{spoken}</p>{/if}
</div>

<style>
  .ta-orb {
    position: relative;
    display: inline-block;
    width: var(--ta-orb-size, 160px);
    height: var(--ta-orb-size, 160px);
    flex: none;
  }

  .ta-orb-stage,
  .ta-orb-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .ta-orb-still {
    position: absolute;
    inset: 16%;
    border-radius: 50%;
    background:
      radial-gradient(circle at 40% 35%, rgb(var(--ta-accent) / 0.35), rgb(var(--ta-accent-2) / 0.12) 60%, transparent 72%),
      radial-gradient(circle, rgb(var(--ta-accent) / 0.6) 1px, transparent 1.6px) 0 0 / 7px 7px;
    box-shadow: 0 0 2.5rem rgb(var(--ta-accent) / 0.3);
  }

  .ta-orb-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
