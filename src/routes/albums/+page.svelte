<script lang="ts">
  // /albums (S17a, S22): "Más reseñados" on the first page, then the most famous saved albums,
  // 48 per page. Listen counts only order the list; they are not shown (S22a).
  import AlbumCard from "$lib/components/AlbumCard.svelte";
  import Pager from "$lib/components/browse/Pager.svelte";
  import { countText, reviewSummary } from "$lib/format";

  let { data } = $props();
</script>

<svelte:head>
  <title>Álbumes{data.paging.page > 1 ? `, página ${data.paging.page}` : ""} · SongReview</title>
</svelte:head>

<div class="albums-page">
  <div class="page-header">
    <h1>Álbumes</h1>
    <p>{data.paging.total === 0 ? "Todavía no hay álbumes guardados." : countText(data.paging.total, "savedAlbum")}</p>
  </div>

  {#if data.reviewed.length > 0}
    <section aria-labelledby="reviewed-title">
      <h2 id="reviewed-title">Más reseñados</h2>
      <div class="album-grid">
        {#each data.reviewed as album (album.mbid)}
          <AlbumCard
            href={album.href}
            title={album.title}
            artist={album.artist}
            coverUrl={album.coverUrl}
            detail={reviewSummary(album.reviewCount, album.average)}
          />
        {/each}
      </div>
    </section>
  {:else if data.reviewedUnavailable}
    <p class="note" role="status">No pudimos cargar los álbumes más reseñados en este momento.</p>
  {/if}

  <section aria-labelledby="famous-title">
    <h2 id="famous-title">Más famosos</h2>
    <div class="album-grid">
      {#each data.albums as album (album.mbid)}
        <AlbumCard href={album.href} title={album.title} artist={album.artist} coverUrl={album.coverUrl} />
      {/each}
    </div>
  </section>
  <Pager paging={data.paging} label="Páginas de álbumes" />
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

  .album-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(180px, 40vw), 1fr));
    gap: 20px;
  }

  @media (max-width: 480px) {
    .album-grid {
      gap: 12px;
    }
  }
</style>
