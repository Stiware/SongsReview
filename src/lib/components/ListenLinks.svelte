<script lang="ts">
  import { listenLinks } from "$lib/listen";

  // "Escuchar en" search links (S13). Plain text names, no third-party logos.
  let { title, artist, compact = false }: { title: string; artist: string; compact?: boolean } = $props();

  const links = $derived(listenLinks(title, artist));
</script>

<div class="listen" class:compact role="group" aria-label="Escuchar {title} de {artist}">
  <span class="label" aria-hidden="true">Escuchar en</span>
  <ul>
    {#each links as link (link.platform)}
      <li>
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="{link.platform}: {title} de {artist} (se abre en una pestaña nueva)"
        >{link.platform}</a>
      </li>
    {/each}
  </ul>
</div>

<style>
  .listen {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .label {
    font-size: 0.85rem;
    font-weight: 500;
    color: var(--text-secondary);
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: inline-flex;
    align-items: center;
    min-height: 28px;
    padding: 4px 12px;
    border: 1px solid var(--border);
    border-radius: 20px;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--primary-light);
    text-decoration: none;
    transition: all 0.2s;
  }

  a:hover {
    text-decoration: none;
    border-color: var(--primary-text);
    background: var(--primary);
    color: white;
  }

  a:focus-visible {
    outline: 2px solid var(--primary-light);
    outline-offset: 2px;
  }

  .compact {
    gap: 6px;
  }

  .compact .label {
    font-size: 0.78rem;
    color: var(--text-tertiary);
  }

  .compact a {
    min-height: 24px;
    padding: 2px 9px;
    font-size: 0.74rem;
  }
</style>
