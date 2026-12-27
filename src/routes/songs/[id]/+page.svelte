<script lang="ts">
  import { base } from "$app/paths";
  import { page } from "$app/state";
  import { signInHref } from "$lib/auth";
  import Cover from "$lib/components/Cover.svelte";
  import ListenLinks from "$lib/components/ListenLinks.svelte";

  let { data } = $props();

  const song = $derived(data.song);
  const average = $derived(
    data.reviews.length > 0 ? data.reviews.reduce((sum, r) => sum + r.rating, 0) / data.reviews.length : null
  );
</script>

<svelte:head>
  <title>{song.title} by {song.artist} · SongReview</title>
</svelte:head>

<div class="song-detail">
  <div class="back-link">
    <a href="{base}/">&larr; Back to Home</a>
  </div>
  <div class="detail-card">
    <span class="cover"><Cover src={song.coverUrl} alt="Cover of {song.album ?? song.title}" /></span>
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
            <span class="visually-hidden">Average rating</span>
            {average.toFixed(1)}
          </span>
          <span class="sep" aria-hidden="true">&middot;</span>
          <span>{data.reviews.length} {data.reviews.length === 1 ? "review" : "reviews"}</span>
        {:else}
          <span>No reviews yet</span>
        {/if}
      </div>
      <div class="actions">
        {#if !page.data.user}
          <a class="btn primary" href={base + signInHref(page.url.pathname.slice(base.length))}>Sign in to write a review</a>
        {/if}
      </div>
      <div class="listen"><ListenLinks title={song.title} artist={song.artist} /></div>
    </div>
  </div>

  <section class="reviews-section" aria-labelledby="reviews-title">
    <h2 id="reviews-title">Reviews</h2>
    {#if data.reviews.length === 0}
      <p class="no-reviews">No reviews yet.</p>
    {:else}
      <div class="review-list">
        {#each data.reviews as review (review.id)}
          <article class="review">
            <div class="review-header">
              <div class="review-avatar" aria-hidden="true">{review.author.charAt(0)}</div>
              <div>
                <strong>{review.author}</strong>
                <span class="review-date">{review.when}</span>
              </div>
              <div class="review-rating" role="img" aria-label="{review.rating} out of 5 stars">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</div>
            </div>
            <p>{review.text}</p>
          </article>
        {/each}
      </div>
    {/if}
  </section>
</div>

<style>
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

  .no-reviews {
    margin: 0;
    font-size: 0.9rem;
    color: var(--text-secondary);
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

  .actions {
    display: flex;
    gap: 12px;
    margin-top: 24px;
  }

  .listen {
    margin-top: 20px;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    text-decoration: none;
    padding: 10px 24px;
    border-radius: 24px;
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;
    border: none;
    transition: all 0.2s;
  }

  .btn.primary {
    background: var(--primary);
    color: white;
  }

  .btn.primary:hover {
    text-decoration: none;
    background: var(--primary-hover);
  }

  .reviews-section {
    margin-top: 32px;
  }

  .reviews-section h2 {
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 16px;
  }

  .review-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .review {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 16px;
  }

  .review-header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }

  .review-avatar {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: var(--primary);
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 600;
    font-size: 0.85rem;
    flex-shrink: 0;
  }

  .review-header strong {
    font-size: 0.9rem;
    color: var(--text-primary);
  }

  .review-date {
    display: block;
    font-size: 0.78rem;
    color: var(--text-tertiary);
  }

  .review-rating {
    margin-left: auto;
    color: var(--star);
  }

  .review p {
    margin: 0;
    font-size: 0.9rem;
    color: var(--text-secondary);
    line-height: 1.5;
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
