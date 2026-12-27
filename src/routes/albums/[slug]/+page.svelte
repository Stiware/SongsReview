<script lang="ts">
  import { base } from "$app/paths";
  import { invalidate } from "$app/navigation";
  import Cover from "$lib/components/Cover.svelte";
  import ListenLinks from "$lib/components/ListenLinks.svelte";
  import SongCard from "$lib/components/SongCard.svelte";
  import TrackList from "$lib/components/browse/TrackList.svelte";
  import ReviewSection from "$lib/components/reviews/ReviewSection.svelte";
  import { alsoSaved, artistPath, formatCount, formatDuration, hasArtistPage, type TrackState } from "$lib/browse";

  let { data, form } = $props();

  const album = $derived(data.album);
  const loadHref = $derived(`${base}${album.href}?tracks=1`);

  // A full page load without a saved list answers at once; ask for the list now.
  $effect(() => {
    const tracks = data.tracks;
    if (!(tracks instanceof Promise) && tracks.status === "pending") invalidate("app:album-tracks");
  });

  // A link that only adds `?tracks=1` changes nothing the load depends on, so ask again here.
  function retry(event: MouseEvent) {
    event.preventDefault();
    invalidate("app:album-tracks");
  }

  function totalLength(state: TrackState): string | null {
    if (state.status !== "ok" || state.tracks.some((t) => !t.lengthMs)) return null;
    return formatDuration(state.tracks.reduce((sum, t) => sum + (t.lengthMs ?? 0), 0));
  }
</script>

<svelte:head>
  <title>{album.title} by {album.artist} · SongReview</title>
</svelte:head>

{#snippet waiting()}
  <p class="status" role="status">
    Loading the full track list from MusicBrainz…
    <a href={loadHref}>Load the full track list</a>
  </p>
{/snippet}

{#snippet popular()}
  {#if data.songs.length > 0}
    <h3 class="popular">Popular songs</h3>
    <div class="song-list">
      {#each data.songs as song (song.mbid)}
        <SongCard href={song.href} title={song.title} artist={song.artist} coverUrl={song.coverUrl} />
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet body(state: TrackState)}
  {#if state.status === "ok"}
    <p class="summary">
      {formatCount(state.tracks.length, "song", "songs")}{#if totalLength(state)}, {totalLength(state)}{/if}
    </p>
    <TrackList tracks={state.tracks} albumArtist={album.artist} />
    {@const extra = alsoSaved(data.songs, state.tracks)}
    {#if extra.length > 0}
      <h3 class="popular also">Also saved</h3>
      <div class="song-list">
        {#each extra as song (song.mbid)}
          <SongCard href={song.href} title={song.title} artist={song.artist} coverUrl={song.coverUrl} />
        {/each}
      </div>
    {/if}
  {:else if state.status === "pending"}
    {@render waiting()}
    {@render popular()}
  {:else}
    <p class="status" role="status">
      {#if state.status === "none"}
        MusicBrainz has no track list for this album yet.
      {:else}
        The full track list is not available right now: MusicBrainz is busy.
        <a href={loadHref} onclick={retry}>Try again</a>
      {/if}
    </p>
    {#if data.songs.length > 0}
      {@render popular()}
    {:else}
      <p class="empty">No songs of this album are saved yet.</p>
    {/if}
  {/if}
{/snippet}

<div class="album-detail">
  <div class="back-link">
    <a href="{base}/albums">&larr; All Albums</a>
  </div>
  <div class="album-hero">
    <span class="cover"><Cover src={album.coverUrl} alt="Cover of {album.title}" /></span>
    <div class="info">
      <h1>{album.title}</h1>
      {#if hasArtistPage(album.artistSlug)}
        <a href="{base}{artistPath(album.artistSlug)}" class="artist-link">{album.artist}</a>
      {:else}
        <span class="artist-link">{album.artist}</span>
      {/if}
      {#if album.listenCount > 0}
        <div class="meta">{formatCount(album.listenCount, "listen", "listens")}</div>
      {/if}
      {#if data.reviews.average !== null}
        <p class="reviews">
          <span class="star" aria-hidden="true">★</span> {data.reviews.average.toFixed(1)}<span class="sr"> average rating</span>
          · {formatCount(data.reviews.count, "review", "reviews")}
        </p>
      {:else if !data.reviews.unavailable}
        <p class="reviews">No reviews yet</p>
      {/if}
      <div class="listen" id="listen"><ListenLinks title={album.title} artist={album.artist} /></div>
    </div>
  </div>

  <section class="tracklist" aria-labelledby="tracklist-title">
    <h2 id="tracklist-title">Tracklist</h2>
    {#await data.tracks}
      {@render waiting()}
      {@render popular()}
    {:then state}
      {@render body(state)}
    {/await}
  </section>

  <ReviewSection reviews={data.reviews} {form} title={album.title} />
</div>

<style>
  .album-detail {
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

  .album-hero {
    display: flex;
    gap: 28px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 28px;
    margin-bottom: 32px;
  }

  .cover {
    width: 200px;
    height: 200px;
    border-radius: 14px;
    flex-shrink: 0;
  }

  .info {
    min-width: 0;
  }

  .info h1 {
    margin: 0 0 8px;
    font-size: 1.8rem;
    font-weight: 700;
    color: var(--text-primary);
    overflow-wrap: anywhere;
  }

  .artist-link {
    display: block;
    color: var(--primary-text);
    font-size: 1.1rem;
    margin-bottom: 12px;
  }

  .meta, .reviews {
    margin: 0;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .reviews {
    margin-top: 4px;
    color: var(--text-tertiary);
  }

  .star {
    color: var(--star);
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .listen {
    margin-top: 20px;
  }

  .tracklist h2 {
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 16px;
  }

  .summary {
    margin: -8px 0 12px;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .status, .empty {
    margin: 0 0 16px;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .status a {
    margin-left: 4px;
    color: var(--primary-text);
  }

  .popular {
    margin: 0 0 12px;
    font-size: 1rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .also {
    margin-top: 24px;
  }

  .song-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  @media (max-width: 640px) {
    .album-hero {
      flex-direction: column;
      gap: 20px;
      padding: 20px;
    }

    .cover {
      width: 160px;
      height: 160px;
    }
  }
</style>
