<script lang="ts">
  // A 1 to 5 rating as stars, read out as "N de 5".
  import { ratingText } from "$lib/format";

  let { rating }: { rating: number } = $props();

  const stars = $derived("★".repeat(rating) + "☆".repeat(Math.max(0, 5 - rating)));
</script>

<span class="stars"><span aria-hidden="true">{stars}</span><span class="sr">{ratingText(rating)}</span></span>

<style>
  .stars {
    color: var(--star);
    letter-spacing: 1px;
    white-space: nowrap;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
