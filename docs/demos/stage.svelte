<script lang="ts">
  import { PixelSprite, SpeechBubble, Stage } from "tallao";

  const plant = [["..gg..", ".gggg.", "gg.ggg", ".gggg.", "..pp..", ".pppp.", ".pppp."]];
  const palette = { g: "#4f9d69", p: "#a0663a" };
</script>

<Stage width={160} height={90} pixelated zoomable label="A small room">
  <div style="position: absolute; inset: 0; background: rgb(var(--ta-text) / 0.06)"></div>
  <div style="position: absolute; left: 0; right: 0; top: 0; height: 24px; background: rgb(var(--ta-text) / 0.14)"></div>
  <PixelSprite frames={plant} {palette} style="position: absolute; left: 12px; top: 60px" />
  <PixelSprite frames={plant} {palette} style="position: absolute; left: 140px; top: 60px" />
  <div style="position: absolute; left: 60px; top: 30px; transform: scale(0.35); transform-origin: 0 0">
    <SpeechBubble pixel tone="success">Sync OK</SpeechBubble>
  </div>
</Stage>
