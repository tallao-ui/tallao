<!-- layout: stack -->
<script lang="ts">
  import { Button, CartLine } from "tallao";

  let quantity = $state(2);
  let inCart = $state(true);
</script>

{#if inCart}
  <CartLine
    title="Mini speaker"
    detail="Graphite"
    price={29.99}
    currency="USD"
    {quantity}
    max={3}
    note={quantity === 3 ? "Only 3 left" : undefined}
    onquantity={(n) => (quantity = n)}
    onremove={() => (inCart = false)}
  />
{:else}
  <Button variant="secondary" onclick={() => (inCart = true)}>Put it back</Button>
{/if}
