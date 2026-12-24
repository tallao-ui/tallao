<!-- layout: wide -->
<script lang="ts">
  import { ProductCard } from "tallao";

  const photo = (body: string) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${body}</svg>`)}`;
  const speaker = photo('<rect x="45" y="50" width="110" height="105" rx="30" fill="#3b3b40"/><ellipse cx="100" cy="60" rx="46" ry="13" fill="#5b5b62"/>');
  const mouse = photo('<rect x="62" y="35" width="76" height="130" rx="38" fill="#7c8794"/><rect x="96" y="55" width="8" height="28" rx="4" fill="#3b3b40"/>');
</script>

<div style="display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr))">
  <ProductCard level={2} href="#speaker" title="Mini speaker" detail="12 h battery, IPX7" image={speaker} price={29.99} compareAt={39.99} currency="USD" badge="New"
    colors={[{ label: "Graphite", color: "#3b3b40" }, { label: "Sage", color: "#8fa394" }]} />
  <ProductCard level={2} href="#mouse" title="Wireless mouse" detail="49 g, 8,000 Hz" image={mouse} price={45} currency="USD" from />
  <ProductCard level={2} href="#mouse-white" title="Wireless mouse, large" detail="58 g, 4,000 Hz" image={mouse} price={52} currency="USD" soldOut />
</div>
