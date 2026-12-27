<script lang="ts">
  // "Últimas reseñas" (S16b, S20e): the latest reviews by anyone as cards with a large cover,
  // title, artist, stars, author, date and the start of the text. Four columns on wide screens,
  // two on tablets and phones. With none, an invitation to write the first.
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";
  import { kindLabel } from "$lib/format";
  import type { HomeReview } from "$lib/home";
  import Stars from "./Stars.svelte";

  let { reviews, unavailable = false }: { reviews: HomeReview[]; unavailable?: boolean } = $props();
</script>

<section aria-labelledby="latest-title">
  <h2 id="latest-title">Últimas reseñas</h2>
  {#if reviews.length > 0}
    <ul class="grid">
      {#each reviews as review (review.id)}
        <li>
          <article class="card">
            <a class="cover" href="{base}{review.work.href}" tabindex="-1" aria-hidden="true"><Cover src={review.work.coverUrl} /></a>
            <h3 class="title"><a href="{base}{review.work.href}">{review.work.title}</a></h3>
            <p class="artist">
              {review.work.artist}{#if review.work.kind === "album"}{" · "}{kindLabel("album")}{/if}
            </p>
            <p class="rating"><Stars rating={review.rating} /></p>
            <p class="text">{review.text}</p>
            <p class="by">{review.author} · {review.when}</p>
          </article>
        </li>
      {/each}
    </ul>
  {:else if unavailable}
    <p class="empty" role="status">No pudimos cargar las reseñas. Vuelve a intentarlo en unos segundos.</p>
  {:else}
    <p class="empty">Todavía no hay reseñas. Busca una canción o un álbum que te encante y escribe la primera.</p>
  {/if}
</section>

<style>
  h2 {
    margin: 32px 0 16px;
    font-size: 1.3rem;
    color: var(--text-primary);
  }

  .grid {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 20px;
  }

  .card {
    display: flex;
    flex-direction: column;
    height: 100%;
    box-sizing: border-box;
    padding: 16px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 14px;
    line-height: 1.45;
  }

  .cover {
    display: block;
    aspect-ratio: 1;
    border-radius: 10px;
    overflow: hidden;
    margin-bottom: 12px;
  }

  p {
    margin: 0;
  }

  .title {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .title a {
    color: var(--text-primary);
  }

  .artist {
    margin-top: 2px;
    font-size: 0.85rem;
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }

  .rating {
    margin-top: 6px;
  }

  .text {
    margin-top: 8px;
    font-size: 0.92rem;
    color: var(--text-primary);
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }

  .by {
    margin-top: auto;
    padding-top: 10px;
    font-size: 0.8rem;
    color: var(--text-tertiary);
    overflow-wrap: anywhere;
  }

  .empty {
    color: var(--text-secondary);
  }

  @media (max-width: 1000px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 480px) {
    h2 {
      margin-top: 24px;
    }
    .grid {
      gap: 12px;
    }
    .card {
      padding: 10px;
    }
    .cover {
      border-radius: 8px;
    }
    .title {
      font-size: 0.92rem;
    }
    .text {
      font-size: 0.85rem;
    }
  }
</style>
