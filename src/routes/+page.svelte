<script lang="ts">
  // The one home (S16): the big search box, then the latest reviews and the popular albums.
  // `design/home-light/02-search-first.html`.
  import HomeSearch from "$lib/components/home/HomeSearch.svelte";
  import LatestReviews from "$lib/components/home/LatestReviews.svelte";
  import PopularAlbums from "$lib/components/home/PopularAlbums.svelte";

  let { data } = $props();
</script>

<svelte:head>
  <title>SongReview: reseñas de canciones y álbumes</title>
</svelte:head>

<div class="home">
  <section class="hero" aria-labelledby="home-title">
    <h1 id="home-title">Encuentra una canción y cuenta qué te parece</h1>
    <p>Busca por título y añade el artista si la canción tiene muchas versiones.</p>
    <HomeSearch />
  </section>

  <LatestReviews reviews={data.reviews} unavailable={data.reviewsUnavailable} />
  <PopularAlbums albums={data.popular} unavailable={data.popularUnavailable} />
</div>

<style>
  .home {
    padding: 8px 0 48px;
  }

  .hero {
    max-width: 800px;
    margin: 24px auto 8px;
  }

  h1 {
    margin: 0;
    font-size: 2.6rem;
    line-height: 1.15;
    letter-spacing: -0.02em;
    text-align: center;
    text-wrap: balance;
    color: var(--text-primary);
  }

  .hero > p {
    margin: 12px auto 24px;
    max-width: 60ch;
    text-align: center;
    line-height: 1.5;
    color: var(--text-secondary);
    text-wrap: balance;
  }

  @media (max-width: 760px) {
    .home {
      padding: 4px 0 32px;
    }
    .hero {
      margin: 8px auto 4px;
    }
    h1 {
      font-size: 1.75rem;
    }
    .hero > p {
      margin: 8px auto 16px;
      font-size: 0.95rem;
    }
  }
</style>
