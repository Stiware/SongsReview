<script lang="ts">
  // Home for visitors without a recent review (S16a): `design/home-light/02-search-first.html`,
  // with the latest 4 reviews by anyone (S20e).
  import type { HomeReview } from "$lib/home";
  import HomeSearch from "./HomeSearch.svelte";
  import LatestReviews from "./LatestReviews.svelte";

  let { reviews, unavailable = false }: { reviews: HomeReview[]; unavailable?: boolean } = $props();
</script>

<div class="search-first">
  <section class="hero" aria-labelledby="home-title">
    <h1 id="home-title">Find a song, say what you think</h1>
    <p>Search by title, and add the artist if the song has many versions.</p>
    <HomeSearch />
  </section>

  <LatestReviews {reviews} {unavailable} />
</div>

<style>
  .search-first {
    padding: 12px 0 44px;
  }

  .hero {
    max-width: 720px;
    margin: 32px auto 16px;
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

  @media (max-width: 760px) {
    .search-first {
      padding: 4px 0 32px;
    }
    .hero {
      margin: 8px auto 8px;
    }
    h1 {
      font-size: 1.8rem;
    }
  }
</style>
