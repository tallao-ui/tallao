<!-- layout: stack -->
<script lang="ts">
  import { MediaGallery } from "tallao";

  const view = (alt: string, body: string) => ({
    alt,
    src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${body}</svg>`)}`,
  });
  const images = [
    view("Front", '<rect x="40" y="45" width="120" height="115" rx="32" fill="#4b4b52"/><circle cx="135" cy="135" r="5" fill="#f26a21"/>'),
    view("Top", '<circle cx="100" cy="100" r="60" fill="#4b4b52"/><path d="M92 85l24 15-24 15z" fill="#f4f4f5"/>'),
    view("Side, with the strap", '<rect x="55" y="45" width="90" height="115" rx="32" fill="#4b4b52"/><path d="M145 70c40-20 40 40 0 30" fill="none" stroke="#f26a21" stroke-width="8"/>'),
  ];
</script>

<MediaGallery label="Photos of the mini speaker" {images} />
