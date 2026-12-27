<script lang="ts">
  // Home for users with a review in the last 5 days (S16a):
  // `design/home-light/03-review-journal.html`. The review of the day, then the latest 4 by
  // anyone without it (S20e).
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";
  import type { HomeReview } from "$lib/home";
  import LatestReviews from "./LatestReviews.svelte";
  import Stars from "./Stars.svelte";

  let {
    reviews,
    reviewOfTheDay,
    unavailable = false
  }: { reviews: HomeReview[]; reviewOfTheDay: HomeReview | null; unavailable?: boolean } = $props();
</script>

<div class="journal">
  {#if reviewOfTheDay}
    {@const featured = reviewOfTheDay}
    {@const href = `${base}${featured.work.href}`}
    <article class="featured" aria-labelledby="day-title">
      <span class="featured-cover"><Cover src={featured.work.coverUrl} /></span>
      <div>
        <h1 id="day-title">Review of the day</h1>
        <blockquote>{featured.text}</blockquote>
        <p>
          <a class="song" {href}>{featured.work.title}</a>
          <span class="muted">by {featured.work.artist}{#if featured.work.album}, from {featured.work.album}{/if}</span>
        </p>
        <p><Stars rating={featured.rating} /> <span class="by">{featured.author}, {featured.when}</span></p>
        <div class="actions">
          <a class="btn primary" href="{href}#review-form">Write a review<span class="sr"> of {featured.work.title}</span></a>
          <a class="btn" href="{href}#listen">Listen<span class="sr"> to {featured.work.title}</span></a>
        </div>
      </div>
    </article>
  {:else}
    <h1 class="sr">Latest reviews</h1>
  {/if}

  <LatestReviews {reviews} {unavailable} />
</div>

<style>
  .journal {
    padding: 12px 0 44px;
    line-height: 1.5;
  }

  .featured {
    display: grid;
    grid-template-columns: minmax(0, 420px) minmax(0, 1fr);
    gap: 48px;
    align-items: center;
    padding-bottom: 48px;
    border-bottom: 1px solid var(--border);
  }

  .featured-cover {
    display: block;
    aspect-ratio: 1;
    border-radius: 16px;
    overflow: hidden;
  }

  h1 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: var(--primary-text);
  }

  .featured blockquote {
    margin: 12px 0 20px;
    font-size: 2.1rem;
    font-weight: 600;
    line-height: 1.25;
    letter-spacing: -0.02em;
    text-wrap: balance;
    color: var(--text-primary);
  }

  p {
    margin: 0;
  }

  .song {
    font-weight: 600;
    color: var(--text-primary);
  }

  .muted {
    color: var(--text-secondary);
  }

  .by {
    font-size: 0.83rem;
    color: var(--text-tertiary);
  }

  .actions {
    display: flex;
    gap: 12px;
    margin-top: 24px;
    flex-wrap: wrap;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 8px 20px;
    border: 1px solid var(--primary-text);
    border-radius: 24px;
    color: var(--primary-text);
    font-size: 0.88rem;
    font-weight: 500;
    white-space: nowrap;
    text-decoration: none;
  }

  .btn:hover,
  .btn.primary {
    background: var(--primary);
    border-color: var(--primary);
    color: #fff;
  }

  .btn.primary:hover {
    background: var(--primary-hover);
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (max-width: 760px) {
    .journal {
      padding: 4px 0 32px;
    }
    .featured {
      grid-template-columns: 1fr;
      gap: 24px;
    }
    .featured-cover {
      max-width: 240px;
    }
    .featured blockquote {
      font-size: 1.5rem;
    }
  }
</style>
