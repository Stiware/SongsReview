<script lang="ts">
  import { base } from "$app/paths";
  import AlbumCard from "$lib/components/AlbumCard.svelte";
  import Cover from "$lib/components/Cover.svelte";
  import SongCard from "$lib/components/SongCard.svelte";
  import { formatCount } from "$lib/browse";

  let { data } = $props();

  const artist = $derived(data.artist);
</script>

<svelte:head>
  <title>{artist.name} · SongReview</title>
</svelte:head>

<div class="artist-detail">
  <div class="back-link">
    <a href="{base}/artists">&larr; All Artists</a>
  </div>
  <div class="artist-hero">
    <span class="image"><Cover src={artist.photo?.imageUrl ?? artist.coverUrl} alt={artist.photo ? artist.name : ""} /></span>
    <div class="info">
      <h1>{artist.name}</h1>
      <div class="stats">
        <span>{formatCount(artist.albumCount, "saved album", "saved albums")}</span>
        <span aria-hidden="true">&middot;</span>
        <span>{formatCount(artist.songCount, "saved song", "saved songs")}</span>
        {#if artist.listenCount > 0}
          <span aria-hidden="true">&middot;</span>
          <span>{formatCount(artist.listenCount, "listen", "listens")}</span>
        {/if}
      </div>
      {#if artist.photo}
        <p class="credit">
          <a href={artist.photo.credit} target="_blank" rel="noopener noreferrer">Photo: Wikimedia Commons<span class="visually-hidden"> (opens in a new tab)</span></a>
        </p>
      {:else if artist.coverUrl}
        <p class="credit">Picture: cover of their most listened album</p>
      {/if}
    </div>
  </div>

  {#if data.albums.length > 0}
    <section class="albums-section" aria-labelledby="albums-title">
      <h2 id="albums-title">Albums</h2>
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
    </section>
  {/if}

  {#if data.others.length > 0}
    <section class="songs-section" aria-labelledby="songs-title">
      <h2 id="songs-title">{data.albums.length > 0 ? "Other songs" : "Songs"}</h2>
      <div class="song-list">
        {#each data.others as song (song.mbid)}
          <SongCard href={song.href} title={song.title} artist={song.artist} album={song.album} coverUrl={song.coverUrl} />
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .artist-detail {
    max-width: 800px;
    margin: 0 auto;
  }

  .back-link {
    margin-bottom: 20px;
  }

  .back-link a {
    color: var(--text-secondary);
    font-size: 0.9rem;
  }

  .back-link a:hover {
    color: var(--primary-text);
  }

  .artist-hero {
    display: flex;
    align-items: center;
    gap: 28px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 28px;
    margin-bottom: 32px;
  }

  .image {
    width: 160px;
    height: 160px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .info {
    min-width: 0;
  }

  .info h1 {
    margin: 0 0 6px;
    font-size: 1.8rem;
    font-weight: 700;
    color: var(--text-primary);
    overflow-wrap: anywhere;
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin: 10px 0;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .credit {
    margin: 10px 0 0;
    font-size: 0.78rem;
    color: var(--text-tertiary);
  }

  .credit a {
    color: var(--text-tertiary);
  }

  .credit a:hover {
    color: var(--primary-text);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  h2 {
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 16px;
  }

  .albums-section {
    margin-bottom: 32px;
  }

  .album-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(180px, 40vw), 1fr));
    gap: 20px;
  }

  .song-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  @media (max-width: 640px) {
    .artist-hero {
      flex-direction: column;
      align-items: flex-start;
      gap: 20px;
      padding: 20px;
    }

    .image {
      width: 120px;
      height: 120px;
    }

    .album-grid {
      gap: 12px;
    }
  }
</style>
