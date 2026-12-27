<script lang="ts">
  import { page } from "$app/state";
  import SearchResultCard from "$lib/components/SearchResultCard.svelte";
  import type { MusicSearchOutcome } from "$lib/server/search";

  let { data } = $props();

  // Same query with `more=1`: the full MusicBrainz search, added to what we have (S14b).
  const moreHref = $derived(`${page.url.pathname}?${new URLSearchParams({ q: data.q, more: "1" })}`);

  const sections = [
    { id: "songs", label: "Canciones", none: "No encontramos canciones", searching: "Buscando canciones…", grid: false },
    { id: "albums", label: "Álbumes", none: "No encontramos álbumes", searching: "Buscando álbumes…", grid: true }
  ] as const;
</script>

<svelte:head>
  <title>{data.q ? `${data.q} · Buscar` : "Buscar"} · SongReview</title>
</svelte:head>

{#snippet outcome(out: MusicSearchOutcome, label: string, none: string, grid: boolean)}
  {#if out.ok && out.items.length > 0}
    <div class={grid ? "album-grid" : "song-list"}>
      {#each out.items as item (item.mbid)}
        <SearchResultCard {item} />
      {/each}
    </div>
    {#if out.warning}
      <p class="more" role="status">Solo mostramos resultados guardados. {out.warning} <a href={moreHref} data-sveltekit-reload>Reintentar</a></p>
    {:else if out.source === "database"}
      <p class="more"><a href={moreHref}>Buscar más en MusicBrainz</a></p>
    {/if}
  {:else if out.ok}
    <p class="notice" role="status">
      {none} para «{data.q}». Prueba a añadir el nombre del artista, por ejemplo «yesterday beatles».
    </p>
  {:else if out.status === 503 || out.status === 429}
    <p class="notice error" role="alert">
      {label}: {out.message}
      <a href={page.url.pathname + page.url.search} data-sveltekit-reload>Reintentar</a>
    </p>
  {:else}
    <p class="notice error" role="alert">{label}: {out.message}</p>
  {/if}
{/snippet}

<div class="search-page">
  <div class="page-header">
    <h1>Buscar</h1>
    {#if data.state === "empty"}
      <p>Escribe una canción, un artista o un álbum en el buscador de arriba.</p>
    {:else}
      <p>Resultados de «{data.q}»</p>
      <p class="tip">Consejo: añade el nombre del artista para dar con la canción correcta, por ejemplo «yesterday beatles».</p>
    {/if}
  </div>

  {#if data.state === "invalid"}
    <p class="notice error" role="alert">{data.message}</p>
  {:else if data.state === "search"}
    {#each sections as section (section.id)}
      <section aria-labelledby="{section.id}-heading">
        <h2 id="{section.id}-heading">{section.label}</h2>
        {#await data[section.id]}
          <p class="notice" role="status">{section.searching}</p>
        {:then out}
          {@render outcome(out, section.label, section.none, section.grid)}
        {:catch}
          <p class="notice error" role="alert">{section.label}: la búsqueda falló. Vuelve a intentarlo más tarde.</p>
        {/await}
      </section>
    {/each}
  {/if}
</div>

<style>
  .page-header {
    margin-bottom: 24px;
  }

  .page-header h1 {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .page-header p {
    margin: 4px 0 0;
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }

  .page-header .tip {
    font-size: 0.85rem;
    color: var(--text-tertiary);
  }

  section {
    margin-bottom: 32px;
  }

  h2 {
    margin: 0 0 12px;
    font-size: 1.15rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .song-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .album-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 20px;
  }

  .notice {
    margin: 0;
    padding: 16px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }

  .notice.error {
    border-color: var(--danger);
    color: var(--text-primary);
  }

  .more {
    margin: 12px 0 0;
    font-size: 0.9rem;
  }

  .more a {
    color: var(--primary-light);
  }

  .notice a {
    margin-left: 6px;
    color: var(--primary-light);
  }
</style>
