<script lang="ts">
  // "Álbumes populares" (S16c): the most listened saved albums nobody has reviewed yet, so the
  // home is not empty while there are few reviews. Hidden when there are none; a failed read
  // hides only this part.
  import AlbumCard from "$lib/components/AlbumCard.svelte";

  interface Album {
    mbid: string;
    title: string;
    artist: string;
    coverUrl: string | null;
    href: string;
  }

  let { albums, unavailable = false }: { albums: Album[]; unavailable?: boolean } = $props();
</script>

{#if albums.length > 0}
  <section aria-labelledby="popular-title">
    <h2 id="popular-title">Álbumes populares</h2>
    <p class="intro">Muy escuchados y todavía sin reseñas. ¿Te animas con alguno?</p>
    <div class="grid">
      {#each albums as album (album.mbid)}
        <AlbumCard href={album.href} title={album.title} artist={album.artist} coverUrl={album.coverUrl} />
      {/each}
    </div>
  </section>
{:else if unavailable}
  <p class="intro" role="status">No pudimos cargar los álbumes populares en este momento.</p>
{/if}

<style>
  h2 {
    margin: 40px 0 4px;
    font-size: 1.3rem;
    color: var(--text-primary);
  }

  .intro {
    margin: 0 0 16px;
    color: var(--text-secondary);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 20px;
  }

  @media (max-width: 1000px) {
    .grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 600px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
  }
</style>
