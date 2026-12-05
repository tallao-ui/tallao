<script lang="ts">
  import { AgentDesk } from "tallao";
</script>

<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: 1rem">
  <AgentDesk name="Scout" state="working" look="headphones" tone={2} note="Run 3 of today" />
  <AgentDesk name="Quill" state="waiting" look="glasses" tone={4} bubble="2" note="2 waiting for approval" />
  <AgentDesk name="Rook" state="failed" look="cap" tone={1} />
  <AgentDesk name="Juno" state="done" look="beanie" tone={6} />
  <AgentDesk name="Atlas" />
  <AgentDesk name="Vega" state="offline" look="bun" />
</div>
