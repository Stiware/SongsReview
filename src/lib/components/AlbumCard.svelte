<script lang="ts">
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";

  // One album in a grid. `detail` (its reviews) shows only when given.
  let {
    href,
    title,
    artist,
    coverUrl,
    detail = null,
  }: { href: string; title: string; artist: string; coverUrl: string | null; detail?: string | null } = $props();
</script>

<a href="{base}{href}" class="album-card">
  <span class="cover"><Cover src={coverUrl} /></span>
  <span class="title">{title}</span>
  <span class="artist">{artist}</span>
  {#if detail}<span class="meta">{detail}</span>{/if}
</a>

<style>
  .album-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 16px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 14px;
    text-decoration: none;
    color: inherit;
    transition: all 0.2s;
  }

  .album-card:hover {
    text-decoration: none;
    border-color: var(--primary-text);
    box-shadow: 0 4px 16px rgba(106, 13, 173, 0.1);
    transform: translateY(-2px);
  }

  .cover {
    width: 100%;
    aspect-ratio: 1;
    border-radius: 10px;
    margin-bottom: 12px;
  }

  .title, .artist {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .title {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .artist {
    margin-top: 4px;
    font-size: 0.83rem;
    color: var(--text-secondary);
  }

  .meta {
    margin-top: 8px;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--star);
  }

  @media (max-width: 480px) {
    .album-card {
      padding: 10px;
    }
    .title {
      font-size: 0.85rem;
    }
    .cover {
      border-radius: 8px;
    }
  }
</style>
