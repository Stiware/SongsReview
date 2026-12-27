<script lang="ts">
  // The latest reviews by anyone (S20e), in the style of the journal's "Latest reviews":
  // two columns on wide screens, one on phones. With none, an invitation to write the first.
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";
  import type { HomeReview } from "$lib/home";
  import Stars from "./Stars.svelte";

  let {
    reviews,
    unavailable = false,
    title = "Latest reviews"
  }: { reviews: HomeReview[]; unavailable?: boolean; title?: string } = $props();

  const id = $props.id();
</script>

<section aria-labelledby="{id}-title">
  <h2 id="{id}-title">{title}</h2>
  {#if reviews.length > 0}
    <ul class="feed">
      {#each reviews as review (review.id)}
        <li>
          <article class="entry">
            <p class="text">{review.text}</p>
            <footer>
              <a class="thumb" href="{base}{review.work.href}" tabindex="-1" aria-hidden="true"><Cover src={review.work.coverUrl} /></a>
              <span class="work">
                <a class="title" href="{base}{review.work.href}">{review.work.title}</a>
                <span class="muted small">{review.work.artist}{review.work.kind === "album" ? " · Album" : ""}</span>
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
  {:else if unavailable}
    <p class="empty">Reviews can't be loaded right now. Please try again in a few seconds.</p>
  {:else}
    <p class="empty">
      No reviews yet. Search for a song or album you love and write the first one.
    </p>
  {/if}
</section>

<style>
  h2 {
    margin: 40px 0 8px;
    font-size: 1.3rem;
    color: var(--text-primary);
  }

  .feed {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 48px;
  }

  .feed li {
    padding: 24px 0;
    border-bottom: 1px solid var(--border);
  }

  .text {
    margin: 0;
    font-size: 1.15rem;
    line-height: 1.5;
    color: var(--text-primary);
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }

  footer {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    margin-top: 16px;
    line-height: 1.5;
  }

  .thumb {
    display: block;
    width: 48px;
    height: 48px;
    border-radius: 10px;
    overflow: hidden;
  }

  .work {
    min-width: 0;
  }

  .title,
  .work .muted {
    display: block;
    overflow-wrap: anywhere;
  }

  .title {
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

  .who {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }

  .empty {
    margin: 16px 0 0;
    color: var(--text-secondary);
  }

  @media (max-width: 760px) {
    .feed {
      grid-template-columns: 1fr;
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
