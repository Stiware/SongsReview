<script lang="ts">
  import { base } from "$app/paths";
  import { invalidate } from "$app/navigation";
  import Cover from "$lib/components/Cover.svelte";
  import ListenLinks from "$lib/components/ListenLinks.svelte";
  import SongCard from "$lib/components/SongCard.svelte";
  import TrackList from "$lib/components/browse/TrackList.svelte";
  import ReviewSection from "$lib/components/reviews/ReviewSection.svelte";
  import { alsoSaved, artistPath, formatDuration, hasArtistPage, type TrackState } from "$lib/browse";
  import { countText, formatAverage } from "$lib/format";

  let { data, form } = $props();

  const album = $derived(data.album);
  // Narrow screens stack the reviews under the track list; this button reaches them (S23b).
  const hasOwnReview = $derived(data.reviews.reviews.some((r) => r.mine));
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
  <title>{album.title} de {album.artist} · SongReview</title>
</svelte:head>

{#snippet waiting()}
  <p class="status" role="status">
    Cargando la lista completa de canciones desde MusicBrainz…
    <a href={loadHref}>Cargar la lista completa</a>
  </p>
{/snippet}

{#snippet popular()}
  {#if data.songs.length > 0}
    <h3 class="popular">Canciones populares</h3>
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
      {countText(state.tracks.length, "song")}{#if totalLength(state)}, {totalLength(state)}{/if}
    </p>
    <TrackList tracks={state.tracks} albumArtist={album.artist} />
    {@const extra = alsoSaved(data.songs, state.tracks)}
    {#if extra.length > 0}
      <h3 class="popular also">También guardadas</h3>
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
        MusicBrainz todavía no tiene la lista de canciones de este álbum.
      {:else}
        {#if state.status === "limited"}
          Has pedido muchas listas seguidas. Espera un minuto para ver la de este álbum.
        {:else}
          La lista completa no está disponible ahora mismo porque MusicBrainz está ocupado.
        {/if}
        <a href={loadHref} onclick={retry}>Reintentar</a>
      {/if}
    </p>
    {#if data.songs.length > 0}
      {@render popular()}
    {:else}
      <p class="empty">Todavía no hay canciones guardadas de este álbum.</p>
    {/if}
  {/if}
{/snippet}

<div class="album-detail">
  <div class="back-link">
    <a href="{base}/albums">&larr; Todos los álbumes</a>
  </div>
  <div class="album-hero">
    <span class="cover"><Cover src={album.coverUrl} alt="Portada de {album.title}" /></span>
    <div class="info">
      <h1>{album.title}</h1>
      {#if hasArtistPage(album.artistSlug)}
        <a href="{base}{artistPath(album.artistSlug)}" class="artist-link">{album.artist}</a>
      {:else}
        <span class="artist-link">{album.artist}</span>
      {/if}
      <div class="rating-row">
        {#if data.reviews.average !== null}
          <p class="reviews">
            <span class="star" aria-hidden="true">★</span> {formatAverage(data.reviews.average)}<span class="sr">{" "}de calificación media</span>
            · {countText(data.reviews.count, "review")}
          </p>
        {:else if !data.reviews.unavailable}
          <p class="reviews">Sin reseñas todavía</p>
        {/if}
        <a class="to-reviews" href="#reviews">{hasOwnReview ? "Ver tu reseña" : "Escribe una reseña"}</a>
      </div>
      <div class="listen" id="listen"><ListenLinks title={album.title} artist={album.artist} /></div>
    </div>
  </div>

  <!-- Track list, then reviews: side by side on wide screens, stacked below (S23a, S23b). -->
  <div class="columns">
  <section class="tracklist" aria-labelledby="tracklist-title">
    <h2 id="tracklist-title">Lista de canciones</h2>
    {#await data.tracks}
      {@render waiting()}
      {@render popular()}
    {:then state}
      {@render body(state)}
    {/await}
  </section>

  <ReviewSection reviews={data.reviews} {form} title={album.title} />
  </div>
</div>

<style>
  /* The site's full content width (S23a); the song page keeps 800px (S23c). */
  .album-detail {
    margin: 0 auto;
  }

  .columns {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(360px, 2fr);
    gap: 40px;
    align-items: start;
  }

  /* Both columns start at the same height. */
  .columns > :global(#reviews) {
    margin-top: 0;
  }

  .rating-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
    margin-top: 4px;
  }

  .to-reviews {
    display: none;
    align-items: center;
    min-height: 44px;
    padding: 8px 18px;
    border-radius: 24px;
    background: var(--primary);
    color: #fff;
    font-size: 0.88rem;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
  }

  .to-reviews:hover {
    background: var(--primary-hover);
    text-decoration: none;
  }

  @media (max-width: 959px) {
    .columns {
      display: block;
    }
    .columns > :global(#reviews) {
      margin-top: 32px;
    }
    .to-reviews {
      display: inline-flex;
    }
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

  .reviews {
    margin: 0;
    font-size: 0.9rem;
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
