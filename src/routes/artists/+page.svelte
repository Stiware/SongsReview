<script lang="ts">
  import ArtistCard from "$lib/components/ArtistCard.svelte";
  import Pager from "$lib/components/browse/Pager.svelte";
  import { formatCount } from "$lib/browse";

  let { data } = $props();
</script>

<svelte:head>
  <title>Artists{data.paging.page > 1 ? `, page ${data.paging.page}` : ""} · SongReview</title>
</svelte:head>

<div class="artists-page">
  <div class="page-header">
    <h1>Artists</h1>
    <p>
      {data.paging.total === 0
        ? "No artists saved yet."
        : `${formatCount(data.paging.total, "artist", "artists")} in the saved catalog, most listened first`}
    </p>
  </div>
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
  <Pager paging={data.paging} label="Artist pages" />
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
