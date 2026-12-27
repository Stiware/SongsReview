<script lang="ts">
  import AlbumCard from "$lib/components/AlbumCard.svelte";
  import Pager from "$lib/components/browse/Pager.svelte";
  import { formatCount } from "$lib/browse";

  let { data } = $props();
</script>

<svelte:head>
  <title>Albums{data.paging.page > 1 ? `, page ${data.paging.page}` : ""} · SongReview</title>
</svelte:head>

<div class="albums-page">
  <div class="page-header">
    <h1>Albums</h1>
    <p>
      {data.paging.total === 0
        ? "No albums saved yet."
        : `${formatCount(data.paging.total, "saved album", "saved albums")}, most listened first`}
    </p>
  </div>
  <div class="album-grid">
    {#each data.albums as album (album.mbid)}
      <AlbumCard
        href={album.href}
        title={album.title}
        artist={album.artist}
        coverUrl={album.coverUrl}
        detail={album.listenCount > 0 ? formatCount(album.listenCount, "listen", "listens") : null}
      />
    {/each}
  </div>
  <Pager paging={data.paging} label="Album pages" />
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
