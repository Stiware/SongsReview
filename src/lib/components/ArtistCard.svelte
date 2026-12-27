<script lang="ts">
  import { base } from "$app/paths";
  import Cover from "$lib/components/Cover.svelte";
  import { countText } from "$lib/format";

  // One artist in a grid: the credited photo, or the cover of their most listened album, with
  // their saved albums and songs, or `detail` (their reviews) instead.
  let {
    href,
    name,
    imageUrl,
    albumCount = 0,
    songCount = 0,
    detail = null,
  }: {
    href: string;
    name: string;
    imageUrl: string | null;
    albumCount?: number;
    songCount?: number;
    detail?: string | null;
  } = $props();
</script>

<a href="{base}{href}" class="artist-card">
  <span class="image"><Cover src={imageUrl} /></span>
  <span class="name">{name}</span>
  <span class="stats">
    {#if detail}
      <span class="detail">{detail}</span>
    {:else}
      <span>{countText(albumCount, "album")}</span>
      <span>{countText(songCount, "song")}</span>
    {/if}
  </span>
</a>

<style>
  .artist-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    text-align: center;
    padding: 20px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 14px;
    text-decoration: none;
    color: inherit;
    transition: all 0.2s;
  }

  .artist-card:hover {
    text-decoration: none;
    border-color: var(--primary-text);
    box-shadow: 0 4px 16px rgba(106, 13, 173, 0.1);
    transform: translateY(-2px);
  }

  .image {
    width: 120px;
    height: 120px;
    border-radius: 50%;
    margin-bottom: 12px;
  }

  .name {
    max-width: 100%;
    font-size: 1.05rem;
    font-weight: 600;
    color: var(--text-primary);
    overflow-wrap: anywhere;
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 12px;
    margin-top: 8px;
    font-size: 0.78rem;
    color: var(--text-tertiary);
  }

  .detail {
    font-weight: 600;
    color: var(--star);
  }

  @media (max-width: 480px) {
    .artist-card {
      padding: 12px;
    }
    .image {
      width: 80px;
      height: 80px;
    }
    .stats {
      gap: 2px 8px;
    }
  }
</style>
