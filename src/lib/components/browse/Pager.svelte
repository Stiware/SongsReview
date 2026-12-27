<script lang="ts">
  import { base } from "$app/paths";
  import type { PageInfo } from "$lib/browse";

  // Previous and next links (plain links, so they work without JavaScript).
  let { paging, label }: { paging: PageInfo; label: string } = $props();
</script>

{#if paging.pages > 1}
  <nav class="pager" aria-label={label}>
    {#if paging.previous}
      <a href="{base}{paging.previous}" rel="prev">&larr; Anterior</a>
    {:else}
      <span class="off" aria-hidden="true">&larr; Anterior</span>
    {/if}
    <span class="where" aria-current="page">Página {paging.page} de {paging.pages}</span>
    {#if paging.next}
      <a href="{base}{paging.next}" rel="next">Siguiente &rarr;</a>
    {:else}
      <span class="off" aria-hidden="true">Siguiente &rarr;</span>
    {/if}
  </nav>
{/if}

<style>
  .pager {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 32px;
  }

  a, .off {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    padding: 8px 20px;
    border-radius: 24px;
    font-size: 0.9rem;
    font-weight: 500;
  }

  a {
    border: 1px solid var(--primary-text);
    color: var(--primary-text);
    text-decoration: none;
    transition: all 0.2s;
  }

  a:hover {
    text-decoration: none;
    background: var(--primary);
    border-color: var(--primary);
    color: white;
  }

  .off {
    border: 1px solid var(--border);
    color: var(--text-tertiary);
  }

  .where {
    font-size: 0.9rem;
    color: var(--text-secondary);
  }
</style>
