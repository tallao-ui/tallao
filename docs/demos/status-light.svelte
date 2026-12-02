<script lang="ts">
  import { StatusLight } from "tallao";
</script>

<div style="display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; align-items: center">
  <StatusLight status="ok">Online</StatusLight>
  <StatusLight status="warn">2 modules to check</StatusLight>
  <StatusLight status="down">Bot offline</StatusLight>
  <StatusLight status="live" />
  <StatusLight status="unknown" size="sm" />
</div>
