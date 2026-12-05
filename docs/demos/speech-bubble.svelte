<script lang="ts">
  import { SpeechBubble } from "tallao";
</script>

<div style="display: flex; flex-wrap: wrap; gap: 1.25rem; align-items: center; padding: 1rem 0">
  <SpeechBubble>In the terminal…</SpeechBubble>
  <SpeechBubble tone="warning" tail="left">2 waiting for approval</SpeechBubble>
  <SpeechBubble tone="danger" tail="top">The last run failed</SpeechBubble>
  <SpeechBubble tone="success" pixel>Done!</SpeechBubble>
  <SpeechBubble tone="info" pixel size="sm" tail="right">Let's see</SpeechBubble>
</div>
