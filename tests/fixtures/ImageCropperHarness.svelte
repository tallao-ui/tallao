<!-- ImageCropper with its state shown for the tests; `crop()` is reached through bind:this. -->
<script lang="ts">
  import { ImageCropper, setLabels, es, type ImageCropResult, type ImageCropperType } from "$lib";

  let {
    src = "data:image/png;base64,AAAA",
    aspect = 1,
    outputSize = 128,
    type = "image/png",
    round = false,
    disabled = false,
    spanish = false,
  }: {
    src?: string | null;
    aspect?: number;
    outputSize?: number;
    type?: ImageCropperType;
    round?: boolean;
    disabled?: boolean;
    spanish?: boolean;
  } = $props();

  // svelte-ignore state_referenced_locally
  if (spanish) setLabels(es);

  let zoom = $state(1);
  let cropper: ReturnType<typeof ImageCropper> | undefined = $state();
  let lastCrop = $state<ImageCropResult | null>(null);

  /** What the tests call, as a parent's Save button would. */
  export function save() {
    return cropper!.crop();
  }
</script>

<ImageCropper bind:this={cropper} bind:zoom {src} {aspect} {outputSize} {type} {round} {disabled} data-testid="cropper" oncrop={(r) => (lastCrop = r)} />
<span data-testid="state">{JSON.stringify({ zoom, cropped: lastCrop ? [lastCrop.width, lastCrop.height] : null })}</span>
