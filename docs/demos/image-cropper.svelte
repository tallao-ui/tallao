<!-- layout: stack -->
<script lang="ts">
  import { Button, FileUpload, ImageCropper, type ImageCropResult } from "tallao";

  // A Discord custom emoji: 128×128 PNG, at most 256 KB.
  const svg =
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect width="240" height="160" fill="#7c3aed"/><circle cx="150" cy="70" r="44" fill="#f59e0b"/><path d="M0 160 L80 80 L130 130 L170 100 L240 160Z" fill="#1e293b"/></svg>`,
    );
  let files = $state<File[]>([]);
  let src = $state<string | null>(svg);
  let cropper: ReturnType<typeof ImageCropper> | undefined = $state();
  let result = $state<ImageCropResult | null>(null);

  $effect(() => {
    if (!files[0]) return;
    const url = URL.createObjectURL(files[0]);
    src = url;
    return () => URL.revokeObjectURL(url);
  });
</script>

<FileUpload bind:files accept="image/png,image/jpeg,image/webp,image/gif" />
<ImageCropper bind:this={cropper} {src} outputSize={128} round />
<Button onclick={async () => (result = (await cropper?.crop()) ?? null)}>Save emoji</Button>
{#if result}
  <p style="margin: 0; font-size: 0.8125rem; color: rgb(var(--ta-text-dim))">
    <img src={result.dataUrl} width="32" height="32" alt="Cropped emoji" style="vertical-align: middle" />
    {result.width}×{result.height}, {(result.blob.size / 1024).toFixed(1)} KB{result.blob.size > 256 * 1024 ? " (over 256 KB)" : ""}
  </p>
{/if}
