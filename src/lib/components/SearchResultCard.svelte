<script lang="ts">
  import Cover from "$lib/components/Cover.svelte";
  import ListenLinks from "$lib/components/ListenLinks.svelte";
  import { base } from "$app/paths";
  import { albumPath, songPath } from "$lib/browse";
  import type { SearchItem } from "$lib/server/musicbrainz";

  // One search result (S12d): only its title links to its page, so its listening links are not nested.
  let { item }: { item: SearchItem } = $props();

  // An album's address with only its id redirects to the readable one.
  const href = $derived(base + (item.kind === "song" ? songPath(item.mbid) : albumPath("", item.mbid)));
</script>

{#if item.kind === "song"}
  <article class="song-card">
    <div class="cover"><Cover src={item.coverUrl} /></div>
    <div class="info">
      <h3 class="title"><a {href}>{item.title}</a></h3>
      <p class="artist">{item.artist}</p>
      {#if item.album}<p class="album">{item.album}</p>{/if}
      <div class="listen"><ListenLinks title={item.title} artist={item.artist} compact /></div>
    </div>
  </article>
{:else}
  <article class="album-card">
    <div class="cover"><Cover src={item.coverUrl} /></div>
    <h3 class="title"><a {href}>{item.title}</a></h3>
    <p class="artist">{item.artist}</p>
    <div class="listen"><ListenLinks title={item.title} artist={item.artist} compact /></div>
  </article>
{/if}

<style>
  .title a {
    color: inherit;
  }

  .song-card {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 12px 16px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    transition: all 0.2s;
  }

  .song-card:hover {
    border-color: var(--primary);
    box-shadow: 0 4px 12px rgba(106, 13, 173, 0.1);
  }

  .song-card .cover {
    width: 56px;
    height: 56px;
    border-radius: 8px;
    flex-shrink: 0;
  }

  .info {
    flex: 1;
    min-width: 0;
  }

  .title {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .artist {
    margin: 2px 0 0;
    font-size: 0.85rem;
    color: var(--text-secondary);
  }

  .album {
    margin: 1px 0 0;
    font-size: 0.8rem;
    color: var(--text-tertiary);
  }

  .listen {
    margin-top: 8px;
  }

  .album-card {
    display: flex;
    flex-direction: column;
    padding: 16px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 14px;
    transition: all 0.2s;
  }

  .album-card:hover {
    border-color: var(--primary);
    box-shadow: 0 4px 16px rgba(106, 13, 173, 0.1);
  }

  .album-card .cover {
    width: 100%;
    aspect-ratio: 1;
    border-radius: 10px;
    margin-bottom: 12px;
  }

  .album-card .title {
    font-size: 0.95rem;
  }

  .album-card .artist {
    margin: 4px 0 0;
    font-size: 0.83rem;
  }

  @media (max-width: 480px) {
    .song-card {
      padding: 10px 12px;
      gap: 10px;
    }
    .song-card .cover {
      width: 40px;
      height: 40px;
    }
    .title {
      font-size: 0.9rem;
    }
    .album-card {
      padding: 10px;
    }
    .album-card .title {
      font-size: 0.85rem;
    }
    .album-card .cover {
      border-radius: 8px;
    }
  }
</style>
