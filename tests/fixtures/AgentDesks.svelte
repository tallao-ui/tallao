<!-- Every AgentDesk state and look, for the agent-desk tests. -->
<script lang="ts">
  import { AgentDesk } from "$lib/components";
</script>

<div data-testid="idle"><AgentDesk name="Atlas" /></div>
<div data-testid="working"><AgentDesk name="Scout" state="working" look="headphones" tone={2} /></div>
<div data-testid="waiting"><AgentDesk name="Quill" state="waiting" look="glasses" bubble="3" note="3 waiting for approval" /></div>
<div data-testid="failed"><AgentDesk name="Rook" state="failed" look="cap" /></div>
<div data-testid="blocked"><AgentDesk name="Iris" state="blocked" look="bun" /></div>
<div data-testid="done"><AgentDesk name="Juno" state="done" look="beanie" size="sm" /></div>
<div data-testid="offline"><AgentDesk name="Vega" state="offline" size="lg" /></div>
<div data-testid="custom">
  <AgentDesk name="Nova" state="working" stateLabel="Writing the weekly report" data-agent="a1" class="mine">
    <span data-testid="extra">4 runs today</span>
  </AgentDesk>
</div>
