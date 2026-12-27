<script lang="ts">
  // Home for visitors without a recent review (S16a): `design/home-light/02-search-first.html`.
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";
  import type { HomeReview } from "$lib/home";
  import HomeSearch from "./HomeSearch.svelte";
  import Stars from "./Stars.svelte";

  let { reviews }: { reviews: HomeReview[] } = $props();
</script>

<div class="search-first">
  <section class="hero" aria-labelledby="home-title">
    <h1 id="home-title">Find a song, say what you think</h1>
    <p>Search by title, and add the artist if the song has many versions.</p>
    <HomeSearch />
  </section>

  {#if reviews.length > 0}
    <section aria-labelledby="just-reviewed">
      <h2 id="just-reviewed">Just reviewed</h2>
      <ul class="grid">
        {#each reviews as review (review.id)}
          <li>
            <a class="card" href="{base}/songs/{review.song.id}">
              <span class="cover"><Cover src={review.song.coverUrl} /></span>
              <span class="title">{review.song.title}</span>
              <span class="artist">{review.song.artist}</span>
              <span class="meta"><Stars rating={review.rating} /> <span class="author">{review.author}</span></span>
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

<style>
  .search-first {
    padding: 12px 0 44px;
  }

  .hero {
    max-width: 720px;
    margin: 32px auto 56px;
  }

  h1 {
    margin: 0;
    font-size: 2.4rem;
    line-height: 1.15;
    letter-spacing: -0.02em;
    text-align: center;
    text-wrap: balance;
    color: var(--text-primary);
  }

  .hero > p {
    margin: 12px 0 24px;
    text-align: center;
    line-height: 1.5;
    color: var(--text-secondary);
  }

  h2 {
    margin: 0 0 16px;
    font-size: 1.3rem;
    color: var(--text-primary);
  }

  .grid {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 24px 20px;
  }

  .card {
    display: flex;
    flex-direction: column;
    line-height: 1.5;
    color: var(--text-primary);
    text-decoration: none;
  }

  .card:hover {
    text-decoration: none;
  }

  .card:hover .title {
    text-decoration: underline;
  }

  .cover {
    display: block;
    aspect-ratio: 1;
    margin-bottom: 10px;
    border-radius: 10px;
    overflow: hidden;
  }

  .title {
    font-weight: 600;
  }

  .artist,
  .meta {
    font-size: 0.83rem;
  }

  .artist {
    color: var(--text-secondary);
  }

  .author {
    color: var(--text-tertiary);
  }

  @media (max-width: 1000px) {
    .grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 760px) {
    .search-first {
      padding: 4px 0 32px;
    }
    .hero {
      margin: 8px auto 40px;
    }
    h1 {
      font-size: 1.8rem;
    }
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
