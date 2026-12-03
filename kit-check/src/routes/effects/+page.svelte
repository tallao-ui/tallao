<!--
  The effects and interaction components in a real browser (tests/effects.spec.ts): the canvas
  pieces draw pixels after hydration and hold still under reduced motion, the confirm controls
  act only when held or slid, and nothing warns about hydration.
-->
<script lang="ts">
  import {
    AsciiWake,
    AvatarGroup,
    Button,
    ColorPicker,
    DotGlobe,
    DotMatrix,
    DynamicIsland,
    EdgeLight,
    Grain,
    HoldToConfirm,
    HoverCard,
    HubDiagram,
    Metaballs,
    ParticleField,
    RadialMenu,
    SegmentCountdown,
    SlideToConfirm,
    Switch,
    ThinkingOrb,
    TiltCard,
    WorldClock,
  } from "tallao";

  let held = $state(0);
  let slid = $state(0);
  let picked = $state("");
  let color = $state("#3dc1ea");
  const NOW = Date.parse("2026-12-02T12:00:00Z");
</script>

<h1>Effects</h1>

<section class="row">
  <div class="box" data-canvas="globe">
    <DotGlobe
      label="Members by country"
      hub={{ lat: 9, lon: -79.5, label: "Panama" }}
      points={[
        { lat: 40.4, lon: -3.7, value: 120, label: "Madrid" },
        { lat: -12, lon: -77, value: 80, label: "Lima" },
      ]}
      arcs={[{ from: { lat: 40.4, lon: -3.7 } }, { from: { lat: -12, lon: -77 } }]}
    />
  </div>
  <div class="box" data-canvas="orb"><ThinkingOrb state="thinking" status="Thinking" /></div>
  <div class="box rel" data-canvas="particles"><ParticleField shape="sphere" /></div>
  <div class="box" data-canvas="ascii"><AsciiWake /></div>
  <div class="box" data-canvas="metaballs"><Metaballs loading label="Loading" /></div>
</section>

<section class="row">
  <DynamicIsland activities={[{ id: "deploy", label: "Deploying", detail: "42%", progress: 0.42 }]} />
  <HubDiagram
    label="Bot topology"
    hubLabel="Bot"
    nodes={[
      { id: "gw", label: "Gateway", status: "ok" },
      { id: "db", label: "Database", status: "warn" },
      { id: "ai", label: "Agent", status: "ok" },
    ]}
  />
  <div style="width: 12rem"><DotMatrix label="Messages per hour" data={[3, 8, 5, 12, 9, 4]} scrub /></div>
  <SegmentCountdown until={NOW + 90_000_000} now={NOW} label="Giveaway" />
  <WorldClock now={NOW} zones={[{ timeZone: "America/Panama", label: "Panama" }, { timeZone: "Europe/Madrid", label: "Madrid" }]} />
</section>

<section class="row">
  <EdgeLight><div class="card">Edge light</div></EdgeLight>
  <TiltCard><div class="card">Tilt</div></TiltCard>
  <div class="box rel"><Grain /><p>Grain</p></div>
  <Switch label="Tickets" variant="liquid" />
  <HoldToConfirm duration={600} onconfirm={() => held++}>Delete command</HoldToConfirm>
  <output data-testid="held">{held}</output>
  <SlideToConfirm onconfirm={() => slid++} />
  <output data-testid="slid">{slid}</output>
  <RadialMenu
    label="Member actions"
    items={[
      { label: "Kick", icon: "x", onselect: () => (picked = "Kick") },
      { label: "Mute", icon: "slash", onselect: () => (picked = "Mute") },
      { label: "Ban", icon: "trash", onselect: () => (picked = "Ban") },
    ]}
  />
  <output data-testid="picked">{picked}</output>
  <HoverCard>
    {#snippet trigger(props)}<Button {...props}>vortex</Button>{/snippet}
    <p>Level 12 · 3,400 coins</p>
  </HoverCard>
  <AvatarGroup avatars={[{ name: "Ana" }, { name: "Bo" }, { name: "Cy" }, { name: "Di" }, { name: "Ed" }, { name: "Flo" }]} max={4} />
  <ColorPicker bind:value={color} ariaLabel="Embed colour" />
</section>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    align-items: start;
    margin-block: 1rem;
  }
  .box {
    width: 16rem;
    height: 16rem;
  }
  .rel {
    position: relative;
  }
  .card {
    padding: 2rem;
  }
</style>
