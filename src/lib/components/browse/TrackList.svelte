<script lang="ts">
  import { base } from "$app/paths";
  import { formatDuration, songPath, type Track } from "$lib/browse";

  // An album's full track list in order, by disc when there is more than one (S17h).
  // A track's artist shows only when it differs from the album's.
  let { tracks, albumArtist }: { tracks: Track[]; albumArtist: string } = $props();

  const discs = $derived.by(() => {
    const byDisc = new Map<number, Track[]>();
    for (const t of tracks) byDisc.set(t.disc, [...(byDisc.get(t.disc) ?? []), t]);
    return [...byDisc.entries()].map(([disc, list]) => ({ disc, list }));
  });
</script>

{#each discs as { disc, list } (disc)}
  {#if discs.length > 1}<h3 class="disc">Disco {disc}</h3>{/if}
  <ol class="tracks">
    {#each list as track (track.position)}
      <li>
        <span class="number" aria-hidden="true">{track.position}</span>
        <a href="{base}{songPath(track.mbid)}" class="title">
          {track.title}
          {#if track.artist && track.artist !== albumArtist}<span class="artist">{track.artist}</span>{/if}
        </a>
        {#if formatDuration(track.lengthMs)}
          <span class="duration">{formatDuration(track.lengthMs)}</span>
        {/if}
      </li>
    {/each}
  </ol>
{/each}

<style>
  .disc {
    margin: 20px 0 8px;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .tracks {
    margin: 0;
    padding: 0;
    list-style: none;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
  }

  li {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 16px;
    border-top: 1px solid var(--border);
  }

  li:first-child {
    border-top: 0;
  }

  .number {
    width: 2ch;
    flex-shrink: 0;
    text-align: right;
    font-size: 0.85rem;
    color: var(--text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .title {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    padding: 12px 0;
    font-size: 0.95rem;
    font-weight: 500;
    color: var(--text-primary);
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  .title:hover {
    color: var(--primary-text);
    text-decoration: underline;
  }

  .artist {
    font-size: 0.83rem;
    font-weight: 400;
    color: var(--text-secondary);
  }

  .duration {
    flex-shrink: 0;
    font-size: 0.83rem;
    color: var(--text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 480px) {
    li {
      gap: 10px;
      padding: 0 12px;
    }
  }
</style>
