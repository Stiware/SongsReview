<script lang="ts">
  // /artists (S17b, S22): "Más reseñados" on the first page, then the most famous artists of the
  // saved catalog, 48 per page. Listen counts only order the list; they are not shown (S22a).
  import ArtistCard from "$lib/components/ArtistCard.svelte";
  import Pager from "$lib/components/browse/Pager.svelte";
  import { countText, reviewSummary } from "$lib/format";

  let { data } = $props();
</script>

<svelte:head>
  <title>Artistas{data.paging.page > 1 ? `, página ${data.paging.page}` : ""} · SongReview</title>
</svelte:head>

<div class="artists-page">
  <div class="page-header">
    <h1>Artistas</h1>
    <p>{data.paging.total === 0 ? "Todavía no hay artistas guardados." : countText(data.paging.total, "savedArtist")}</p>
  </div>

  {#if data.reviewed.length > 0}
    <section aria-labelledby="reviewed-title">
      <h2 id="reviewed-title">Más reseñados</h2>
      <div class="artist-grid">
        {#each data.reviewed as artist (artist.slug)}
          <ArtistCard
            href={artist.href}
            name={artist.name}
            imageUrl={artist.imageUrl}
            detail={reviewSummary(artist.reviewCount, artist.average)}
          />
        {/each}
      </div>
    </section>
  {:else if data.reviewedUnavailable}
    <p class="note" role="status">No pudimos cargar los artistas más reseñados en este momento.</p>
  {/if}

  <section aria-labelledby="famous-title">
    <h2 id="famous-title">Más famosos</h2>
    <div class="artist-grid">
      {#each data.artists as artist (artist.slug)}
        <ArtistCard
          href={artist.href}
          name={artist.name}
          imageUrl={artist.photo?.imageUrl ?? artist.coverUrl}
          albumCount={artist.albumCount}
          songCount={artist.songCount}
        />
      {/each}
    </div>
  </section>
  <Pager paging={data.paging} label="Páginas de artistas" />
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
  }

  h2 {
    margin: 0 0 16px;
    font-size: 1.3rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  section + section {
    margin-top: 40px;
  }

  .note {
    margin: 0 0 24px;
    color: var(--text-secondary);
  }

  .artist-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(200px, 40vw), 1fr));
    gap: 20px;
  }

  @media (max-width: 480px) {
    .artist-grid {
      gap: 12px;
    }
  }
</style>
