<script lang="ts">
  import { PixelSprite } from "tallao";

  const palette = {
    k: "rgb(var(--ta-text) / 0.85)",
    s: "#f2c9a0",
    h: "#5b3a29",
    t: "rgb(var(--ta-accent))",
    w: "rgb(var(--ta-surface))",
  };
  // Two frames: the arms down, then up.
  const wave = [
    ["..hhhh..", ".hhhhhh.", ".hsssss.", ".sksskk.", "..ssss..", ".tttttt.", "sttttts.", "..t..t.."],
    ["..hhhh..", ".hhhhhh.", ".hsssss.", ".sksskk.", "s.ssss.s", "sttttts.", ".tttttt.", "..t..t.."],
  ];
</script>

<div style="display: flex; gap: 1.5rem; align-items: end">
  <PixelSprite frames={wave} {palette} scale={8} fps={2} ambient={false} label="A person waving" />
  <PixelSprite frames={[wave[0]]} {palette} scale={6} />
  <PixelSprite frames={[wave[0]]} {palette} scale={4} flip />
</div>
