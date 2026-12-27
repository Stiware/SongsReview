<script lang="ts">
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";
  import ListenLinks from "$lib/components/ListenLinks.svelte";
  import ReviewSection from "$lib/components/reviews/ReviewSection.svelte";
  import { countText, formatAverage } from "$lib/format";

  let { data, form } = $props();

  const song = $derived(data.song);
  const average = $derived(data.reviews.average);
  const count = $derived(data.reviews.count);
</script>

<svelte:head>
  <title>{song.title} de {song.artist} · SongReview</title>
</svelte:head>

<div class="song-detail">
  <div class="back-link">
    <a href="{base}/">&larr; Volver al inicio</a>
  </div>
  <div class="detail-card">
    <span class="cover"><Cover src={song.coverUrl} alt="Portada de {song.album ?? song.title}" /></span>
    <div class="info">
      {#if song.genre}<div class="genre-badge">{song.genre}</div>{/if}
      <h1>{song.title}</h1>
      {#if song.artistHref}
        <a href="{base}{song.artistHref}" class="artist-link">{song.artist}</a>
      {:else}
        <span class="artist-link plain">{song.artist}</span>
      {/if}
      {#if song.album}
        {#if song.albumHref}
          <a href="{base}{song.albumHref}" class="album-link">{song.album}</a>
        {:else}
          <span class="album-link plain">{song.album}</span>
        {/if}
      {/if}
      <div class="meta-row">
        {#if song.duration}
          <span class="duration">{song.duration}</span>
          <span class="sep" aria-hidden="true">&middot;</span>
        {/if}
        {#if average !== null}
          <span class="rating">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            <span class="visually-hidden">Calificación media</span>
            {formatAverage(average)}
          </span>
          <span class="sep" aria-hidden="true">&middot;</span>
          <span>{countText(count, "review")}</span>
        {:else if !data.reviews.unavailable}
          <span>Sin reseñas todavía</span>
        {/if}
      </div>
      <div class="listen" id="listen"><ListenLinks title={song.title} artist={song.artist} /></div>
    </div>
  </div>

  <ReviewSection reviews={data.reviews} {form} title={song.title} />
</div>

<style>
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .song-detail {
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

  .detail-card {
    display: flex;
    gap: 32px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 28px;
  }

  .cover {
    width: 220px;
    height: 220px;
    border-radius: 14px;
    flex-shrink: 0;
  }

  .info {
    flex: 1;
    min-width: 0;
  }

  .genre-badge {
    display: inline-block;
    padding: 4px 12px;
    background: var(--accent-bg);
    color: var(--primary-light);
    border-radius: 20px;
    font-size: 0.78rem;
    font-weight: 500;
    margin-bottom: 10px;
  }

  .info h1 {
    margin: 0 0 8px;
    font-size: 1.8rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .artist-link, .album-link {
    display: block;
    color: var(--primary-text);
    font-size: 1rem;
    margin: 2px 0;
  }

  .plain {
    color: var(--text-secondary);
  }

  .info h1 {
    overflow-wrap: anywhere;
  }

  .meta-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 16px;
    font-size: 0.9rem;
    color: var(--text-secondary);
    flex-wrap: wrap;
  }

  .sep {
    color: var(--border);
  }

  .rating {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--star);
    font-weight: 600;
  }

  .listen {
    margin-top: 20px;
  }

  @media (max-width: 640px) {
    .detail-card {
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
