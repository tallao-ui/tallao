<!-- Storefront components with the page owning the state, as an app would. -->
<script lang="ts">
  import { CartLine, MediaGallery, Price, ProductCard, SwatchPicker } from "$lib";

  let color = $state("black");
  let index = $state(0);
  let photos = $state([
    { src: "/front.png", alt: "Front" },
    { src: "/side.png", alt: "Side" },
    { src: "/back.png", alt: "Back" },
  ]);
  let quantity = $state(2);
  let removed = $state(false);
</script>

<Price data-testid="plain" value={49.9} currency="USD" />
<Price data-testid="sale" value={49.9} currency="USD" locale="es-PA" compareAt={59.9} />
<Price data-testid="not-lower" value={49.9} currency="USD" compareAt={49.9} />
<Price data-testid="from" value={20} currency="USD" from />

<form data-testid="form">
  <SwatchPicker
    legend="Color"
    name="color"
    bind:value={color}
    options={[
      { value: "black", label: "Black", color: "#1c1c1e" },
      { value: "sand", label: "Sand", color: "#d8cbb3", soldOut: true },
      { value: "blue", label: "Blue", color: "#46618f", disabled: true },
    ]}
  />
</form>

<MediaGallery label="Photos of Mini X" images={photos} bind:index />
<button onclick={() => (photos = photos.slice(0, 1))}>One photo</button>

<ProductCard href="/products/mini-x" title="Mini X" image="/front.png" detail="12 h battery" price={29.99} currency="USD" badge="New" colors={[{ label: "Black", color: "#1c1c1e" }]}>
  {#snippet actions()}<button>Add Mini X</button>{/snippet}
</ProductCard>
<ProductCard href="/products/mini-y" title="Mini Y" price={19.99} currency="USD" badge="New" soldOut level={2} />

{#if !removed}
  <CartLine title="Mini X" detail="Black" {quantity} max={3} price={10} currency="USD" note="Only 3 left" onquantity={(n) => (quantity = n)} onremove={() => (removed = true)} />
{/if}

<output data-testid="state">{JSON.stringify({ color, index, quantity, removed })}</output>
