<script lang="ts">
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";

  // One song in a list. `detail` (a duration, a track number) shows only when known.
  let {
    href,
    title,
    artist,
    album = null,
    coverUrl,
    detail = null,
  }: {
    href: string;
    title: string;
    artist: string;
    album?: string | null;
    coverUrl: string | null;
    detail?: string | null;
  } = $props();
</script>

<a href="{base}{href}" class="song-card">
  <span class="cover"><Cover src={coverUrl} /></span>
  <span class="info">
    <span class="title">{title}</span>
    <span class="artist">{artist}</span>
    {#if album}<span class="album">{album}</span>{/if}
  </span>
  {#if detail}<span class="meta">{detail}</span>{/if}
</a>

<style>
  .song-card {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 16px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    text-decoration: none;
    color: inherit;
    transition: all 0.2s;
  }

  .song-card:hover {
    text-decoration: none;
    border-color: var(--primary-text);
    box-shadow: 0 4px 12px rgba(106, 13, 173, 0.1);
    transform: translateY(-1px);
  }

  .cover {
    width: 56px;
    height: 56px;
    border-radius: 8px;
    flex-shrink: 0;
  }

  .info {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  .title, .artist, .album {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .title {
    font-size: 1rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .artist {
    margin-top: 2px;
    font-size: 0.85rem;
    color: var(--text-secondary);
  }

  .album {
    margin-top: 1px;
    font-size: 0.8rem;
    color: var(--text-tertiary);
  }

  .meta {
    flex-shrink: 0;
    font-size: 0.83rem;
    color: var(--text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 480px) {
    .song-card {
      padding: 10px 12px;
      gap: 10px;
    }
    .cover {
      width: 40px;
      height: 40px;
    }
    .title {
      font-size: 0.9rem;
    }
  }

  @media (max-width: 640px) {
    .song-card {
      gap: 10px;
    }
  }
</style>
