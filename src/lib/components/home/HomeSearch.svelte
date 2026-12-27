<script lang="ts">
  // The big search box of the home (S16a, S16d). While typing it lists what our
  // database already has (`/api/search?saved=1`, never MusicBrainz); Enter without a chosen
  // result, or no JavaScript at all, opens the full `/search?q=` page.
  import { base } from "$app/paths";
  import { goto } from "$app/navigation";
  import Cover from "$lib/components/Cover.svelte";
  import { albumPath, slugify, songPath } from "$lib/browse";
  import { kindLabel, reviewSummary } from "$lib/format";
  import { enterTarget } from "./homeSearch";

  /** One saved item from `/api/search?saved=1`; the review fields may be missing. */
  interface SavedItem {
    mbid: string;
    kind: "song" | "album";
    title: string;
    artist: string;
    album: string | null;
    coverUrl: string | null;
    reviewCount?: number;
    averageRating?: number | null;
  }

  const MIN_CHARS = 2;
  const DELAY_MS = 250;
  const SONGS = 4;
  const ALBUMS = 2;

  let query = $state("");
  let items = $state<SavedItem[]>([]);
  // idle: nothing to show; done: an answer arrived; failed: only the full-search link.
  let status = $state<"idle" | "loading" | "done" | "failed">("idle");
  let open = $state(false);
  let active = $state(-1);
  let answered = $state("");

  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let requestId = 0;

  const trimmed = $derived(query.trim());
  const moreHref = $derived(`${base}/search?${new URLSearchParams({ q: trimmed, more: "1" })}`);
  const showPanel = $derived(open && trimmed.length >= MIN_CHARS && (status === "done" || status === "failed"));
  const announcement = $derived(
    !showPanel
      ? ""
      : status === "failed"
        ? "Los resultados guardados no están disponibles. Puedes buscar en MusicBrainz."
        : items.length === 0
          ? "Todavía no hay canciones ni álbumes guardados que coincidan."
          : `${items.length} ${items.length === 1 ? "resultado" : "resultados"}. Usa las flechas para elegir uno.`
  );

  // Abandon any pending wait or request when the page goes away.
  $effect(() => () => {
    clearTimeout(timer);
    controller?.abort();
  });

  async function fetchKind(q: string, kind: "song" | "album", signal: AbortSignal): Promise<SavedItem[]> {
    const params = new URLSearchParams({ q, kind, saved: "1" });
    const res = await fetch(`${base}/api/search?${params}`, { signal });
    if (!res.ok) throw new Error(`search answered ${res.status}`);
    const body = (await res.json()) as { items?: SavedItem[] };
    return Array.isArray(body.items) ? body.items : [];
  }

  async function search(q: string) {
    controller?.abort();
    controller = new AbortController();
    const id = ++requestId;
    try {
      const [songs, albums] = await Promise.all([
        fetchKind(q, "song", controller.signal),
        fetchKind(q, "album", controller.signal),
      ]);
      if (id !== requestId) return; // a newer query took over
      // Reviewed items first, otherwise the database order (songs, then albums).
      const merged = [...songs.slice(0, SONGS), ...albums.slice(0, ALBUMS)];
      items = merged
        .map((item, i) => ({ item, i, reviewed: (item.reviewCount ?? 0) > 0 ? 0 : 1 }))
        .sort((a, b) => a.reviewed - b.reviewed || a.i - b.i)
        .map(({ item }) => item);
      answered = q;
      status = "done";
      active = -1;
    } catch {
      if (id !== requestId) return;
      items = [];
      status = "failed";
      active = -1;
    }
  }

  function oninput() {
    clearTimeout(timer);
    open = true;
    // A highlight belongs to the text it was chosen for (S19a).
    active = -1;
    if (trimmed.length < MIN_CHARS) {
      controller?.abort();
      requestId++;
      items = [];
      status = "idle";
      active = -1;
      return;
    }
    status = status === "idle" ? "loading" : status;
    const q = trimmed;
    timer = setTimeout(() => search(q), DELAY_MS);
  }

  function itemHref(item: SavedItem) {
    // Each item opens its own page (S17d). The album address is computed here; the server
    // redirects it if the database's slug differs.
    return base + (item.kind === "song" ? songPath(item.mbid) : albumPath(slugify(item.title), item.mbid));
  }

  function onkeydown(event: KeyboardEvent) {
    const count = showPanel ? items.length : 0;
    switch (event.key) {
      case "ArrowDown":
        if (!open) {
          open = true;
        } else if (count > 0) {
          active = (active + 1) % count;
        }
        event.preventDefault();
        break;
      case "ArrowUp":
        if (count > 0) active = active <= 0 ? count - 1 : active - 1;
        event.preventDefault();
        break;
      case "Enter": {
        // Only a result of the text in the box now, chosen with the keyboard (S19a).
        const target = enterTarget({ items, active, answered, query, shown: showPanel });
        if (target) {
          event.preventDefault();
          open = false;
          goto(itemHref(target));
        }
        // Otherwise the form submits to /search?q=.
        break;
      }
      case "Escape":
        if (open) {
          event.preventDefault();
          open = false;
          active = -1;
        }
        break;
    }
  }

  function onfocusout(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (!next || !(event.currentTarget as HTMLElement).contains(next)) {
      open = false;
      active = -1;
    }
  }

  function detail(item: SavedItem) {
    return `${item.artist} · ${kindLabel(item.kind)}`;
  }

  function reviewsLabel(item: SavedItem): string | null {
    if (item.reviewCount === undefined) return null;
    return reviewSummary(item.reviewCount, typeof item.averageRating === "number" ? item.averageRating : null);
  }
</script>

<div class="home-search" {onfocusout}>
  <form class="search" class:open={showPanel} role="search" method="GET" action="{base}/search">
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="11" cy="11" r="8"/>
      <path d="m21 21-4.3-4.3"/>
    </svg>
    <label class="sr" for="home-q">Buscar canciones, artistas o álbumes</label>
    <input
      id="home-q"
      type="search"
      name="q"
      autocomplete="off"
      placeholder="Canción, álbum o artista"
      role="combobox"
      aria-autocomplete="list"
      aria-controls="home-results"
      aria-expanded={showPanel && items.length > 0}
      aria-activedescendant={showPanel && active >= 0 ? `home-result-${active}` : undefined}
      bind:value={query}
      {oninput}
      {onkeydown}
      onfocus={() => (open = true)}
    />
  </form>

  <!-- Pressing inside the list keeps the focus in the box: Safari does not focus links on
       click, so the list would close before the click lands (S19a). Keyboard users never
       press here, so this needs no key handler. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="panel" hidden={!showPanel} onmousedown={(event) => event.preventDefault()}>
    <ul id="home-results" role="listbox" aria-label="Canciones y álbumes guardados">
      {#each showPanel ? items : [] as item, i (item.kind + item.mbid)}
        <li role="presentation">
          <a
            id="home-result-{i}"
            class="result"
            class:active={i === active}
            role="option"
            aria-selected={i === active}
            tabindex="-1"
            href={itemHref(item)}
          >
            <span class="thumb"><Cover src={item.coverUrl} /></span>
            <span class="text">
              <span class="title">{item.title}</span>
              <span class="detail">{detail(item)}</span>
            </span>
            {#if reviewsLabel(item)}
              <span class="reviews" class:none={item.reviewCount === 0}>{reviewsLabel(item)}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
    {#if status === "done" && items.length === 0}
      <p class="empty">Todavía no hay nada guardado que coincida con «{answered}».</p>
    {/if}
    <a class="more" class:alone={status === "failed" || items.length === 0} href={moreHref}>Buscar más en MusicBrainz</a>
  </div>

  <p class="sr" role="status" aria-live="polite">{announcement}</p>
</div>

<style>
  .home-search {
    position: relative;
  }

  .search {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search svg {
    position: absolute;
    left: 20px;
    color: var(--text-tertiary);
    pointer-events: none;
  }

  .search input {
    width: 100%;
    min-height: 68px;
    padding: 10px 18px 10px 56px;
    border: 2px solid var(--primary-light);
    border-radius: 16px;
    background: var(--bg-card);
    font: inherit;
    font-size: 1.25rem;
    color: var(--text-primary);
  }

  .search input::placeholder {
    color: var(--text-tertiary);
  }

  .search.open input {
    border-radius: 16px 16px 0 0;
  }

  .panel {
    background: var(--bg-elevated);
    border: 2px solid var(--primary-light);
    border-top: 0;
    border-radius: 0 0 16px 16px;
    padding: 8px;
  }

  .panel[hidden] {
    display: none;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .result {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) auto;
    gap: 14px;
    align-items: center;
    min-height: 44px;
    padding: 8px;
    border-radius: 10px;
    color: var(--text-primary);
    text-decoration: none;
  }

  .result:hover,
  .result.active {
    background: var(--accent-bg);
    text-decoration: none;
  }

  .result:hover .title,
  .result.active .title {
    text-decoration: underline;
  }

  .thumb {
    display: block;
    width: 48px;
    height: 48px;
    border-radius: 10px;
    overflow: hidden;
  }

  .text {
    min-width: 0;
  }

  .title,
  .detail {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .title {
    font-weight: 600;
  }

  .detail {
    font-size: 0.83rem;
    color: var(--text-secondary);
  }

  .reviews {
    font-size: 0.83rem;
    font-weight: 600;
    color: var(--star);
  }

  .reviews.none {
    font-weight: 400;
    color: var(--text-tertiary);
  }

  .empty {
    margin: 0;
    padding: 8px;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .more {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 8px;
    margin-top: 8px;
    border-top: 1px solid var(--border);
    color: var(--primary-text);
    font-weight: 500;
  }

  .more.alone {
    margin-top: 0;
    border-top: 0;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (max-width: 760px) {
    .result {
      grid-template-columns: 48px minmax(0, 1fr);
    }
    .reviews {
      grid-column: 2;
    }
    .search input {
      min-height: 60px;
      font-size: 1.1rem;
      padding-left: 50px;
    }
    .search svg {
      left: 18px;
    }
  }
</style>
