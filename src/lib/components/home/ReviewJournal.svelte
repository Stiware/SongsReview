<script lang="ts">
  // Home for users with a review in the last 5 days (S16a):
  // `design/home-light/03-review-journal.html`.
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";
  import type { HomeReview } from "$lib/home";
  import Stars from "./Stars.svelte";

  let { reviews, reviewOfTheDay }: { reviews: HomeReview[]; reviewOfTheDay: HomeReview | null } = $props();

  const latest = $derived(reviews.filter((review) => review.id !== reviewOfTheDay?.id));
</script>

<div class="journal">
  {#if reviewOfTheDay}
    {@const featured = reviewOfTheDay}
    <article class="featured" aria-labelledby="day-title">
      <span class="featured-cover"><Cover src={featured.song.coverUrl} /></span>
      <div>
        <h1 id="day-title">Review of the day</h1>
        <blockquote>{featured.text}</blockquote>
        <p>
          <a class="song" href="{base}/songs/{featured.song.id}">{featured.song.title}</a>
          <span class="muted">by {featured.song.artist}, from {featured.song.album}</span>
        </p>
        <p><Stars rating={featured.rating} /> <span class="by">{featured.author}, {featured.when}</span></p>
        <div class="actions">
          <a class="btn primary" href="{base}/songs/{featured.song.id}">Write a review</a>
          <a class="btn" href="{base}/songs/{featured.song.id}">Listen<span class="sr"> to {featured.song.title}</span></a>
        </div>
      </div>
    </article>
  {:else}
    <h1 class="sr">Latest reviews</h1>
  {/if}

  {#if latest.length > 0}
    <section aria-labelledby="latest-reviews">
      <h2 id="latest-reviews">Latest reviews</h2>
      <ul class="feed">
        {#each latest as review (review.id)}
          <li>
            <article class="entry">
              <blockquote>{review.text}</blockquote>
              <footer>
                <span class="thumb"><Cover src={review.song.coverUrl} /></span>
                <span class="work">
                  <a class="song" href="{base}/songs/{review.song.id}">{review.song.title}</a>
                  <span class="muted small">{review.song.artist}</span>
                </span>
                <span class="who">
                  <Stars rating={review.rating} />
                  <span class="by">{review.author}, {review.when}</span>
                </span>
              </footer>
            </article>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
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

  .small,
  .by {
    font-size: 0.83rem;
  }

  .by {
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

  h2 {
    margin: 40px 0 8px;
    font-size: 1.3rem;
    color: var(--text-primary);
  }

  .feed {
    margin: 0;
    padding: 0;
    list-style: none;
    columns: 2;
    column-gap: 48px;
  }

  .feed li {
    break-inside: avoid;
    padding: 24px 0;
    border-bottom: 1px solid var(--border);
  }

  .entry blockquote {
    margin: 0;
    font-size: 1.15rem;
    line-height: 1.5;
    color: var(--text-primary);
  }

  footer {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    margin-top: 16px;
  }

  .thumb {
    display: block;
    width: 48px;
    height: 48px;
    border-radius: 10px;
    overflow: hidden;
  }

  .work .song,
  .work .muted {
    display: block;
  }

  .who {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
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
    .feed {
      columns: 1;
    }
    footer {
      grid-template-columns: 48px minmax(0, 1fr);
    }
    .who {
      grid-column: 2;
      align-items: flex-start;
    }
  }
</style>
