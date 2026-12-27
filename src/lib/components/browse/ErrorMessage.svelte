<script lang="ts">
  import { base } from "$app/paths";
  import { page } from "$app/state";

  // 404 and 503 pages of the browse routes, in the existing "not found" style.
  let { what, back, backLabel }: { what: string; back: string; backLabel: string } = $props();

  const missing = $derived(page.status === 404);
</script>

<svelte:head>
  <title>{missing ? `${what} not found` : "Catalog unavailable"} · SongReview</title>
</svelte:head>

<div class="not-found">
  <h1>{missing ? `${what} not found` : "The catalog is unavailable"}</h1>
  <p>
    {missing
      ? `There is no ${what.toLowerCase()} at this address.`
      : (page.error?.message ?? "Please try again in a few seconds.")}
  </p>
  <a href="{base}{back}">{backLabel}</a>
</div>

<style>
  .not-found {
    text-align: center;
    padding: 60px 20px;
  }

  h1 {
    color: var(--text-primary);
  }

  p {
    margin: 0 0 16px;
    color: var(--text-secondary);
  }
</style>
