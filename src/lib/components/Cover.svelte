<script lang="ts">
  // A cover that may be slow or missing (Cover Art Archive redirects and can answer 404).
  // The placeholder sits under the image, so it also shows when the image failed before
  // hydration or JavaScript never runs.
  // Only the image that failed is hidden, so a new `src` is tried again (S19b).
  import { showImage } from "./cover";

  let { src, alt = "" }: { src: string | null; alt?: string } = $props();

  let failedSrc = $state<string | null>(null);
  let img: HTMLImageElement | undefined = $state();

  $effect(() => {
    if (img && src && img.complete && img.naturalWidth === 0) failedSrc = src;
  });
</script>

<span class="cover">
  <svg class="placeholder" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 18V5l12-2v13"/>
    <circle cx="6" cy="18" r="3"/>
    <circle cx="18" cy="16" r="3"/>
  </svg>
  {#if src && showImage(src, failedSrc)}
    {@const shown = src}
    <img bind:this={img} src={shown} {alt} loading="lazy" decoding="async" onerror={() => (failedSrc = shown)} />
  {/if}
</span>

<style>
  .cover {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: inherit;
    background: var(--accent-bg);
    color: var(--primary-light);
  }

  .placeholder {
    position: absolute;
    inset: 25%;
    width: 50%;
    height: 50%;
  }

  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    color: transparent;
  }
</style>
