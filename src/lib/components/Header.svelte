<script lang="ts">
  import { base } from "$app/paths";
  import { invalidateAll } from "$app/navigation";
  import { page } from "$app/state";
  import { AUTH_MESSAGES, initialOf, signInHref } from "$lib/auth";
  import { backend } from "$lib/backend";

  // The single bar of the home designs on every page (S16d): logo, navigation, search,
  // theme button and "Iniciar sesión", or the user's name and "Cerrar sesión" (S18b). The home
  // has its own big search box, so the bar leaves its box out there.
  // `route` is the route id, which does not change with `base` (relative while rendering
  // on the server).
  const tabs = [
    { label: "Inicio", href: `${base}/`, route: "/" },
    { label: "Artistas", href: `${base}/artists`, route: "/artists" },
    { label: "Álbumes", href: `${base}/albums`, route: "/albums" },
  ];

  const showSearch = $derived(page.route.id !== "/");

  // Keep the query in the box while on /search (S12d).
  let searchQuery = $derived(
    page.route.id === "/search" ? (page.url.searchParams.get("q") ?? "") : ""
  );
  // Only the id and display name reach the page (`+layout.server.ts`).
  const user = $derived(page.data.user as { id: string; name: string } | null | undefined);
  // The page to come back to after signing in. The app has no base path (`base` is only made
  // relative while rendering), so the address is the page's own path.
  const signIn = $derived(base + signInHref(page.url.pathname + page.url.search));
  let signingOut = $state(false);
  let signOutError = $state("");
  let isDark = $state(false);

  async function signOut() {
    const client = backend();
    if (!client || signingOut) return;
    signingOut = true;
    signOutError = "";
    const { error } = await client.auth.signOut().catch(() => ({ error: true }));
    signOutError = error ? AUTH_MESSAGES.signOutFailed : "";
    // The server reads the session again and every page shows the signed-out state.
    await invalidateAll();
    signingOut = false;
  }

  $effect(() => {
    isDark = document.documentElement.classList.contains("dark");
  });

  function isCurrent(route: string) {
    const id = page.route.id ?? "";
    return route === "/" ? id === "/" : id === route || id.startsWith(`${route}/`);
  }

  function toggleTheme() {
    const now = document.documentElement.classList.toggle("dark");
    isDark = now;
    try { localStorage.setItem("theme", now ? "dark" : "light"); } catch {}
  }
</script>

<header class="header">
  <div class="bar">
    <a href="{base}/" class="logo">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 18V5l12-2v13"/>
        <circle cx="6" cy="18" r="3"/>
        <circle cx="18" cy="16" r="3"/>
      </svg>
      <span>SongReview</span>
    </a>

    <nav class="nav" aria-label="Principal">
      {#each tabs as tab (tab.href)}
        <a href={tab.href} aria-current={isCurrent(tab.route) ? "page" : undefined}>{tab.label}</a>
      {/each}
    </nav>

    {#if showSearch}
      <form class="search-bar" role="search" method="GET" action="{base}/search">
        <svg class="search-icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="8"/>
          <path d="m21 21-4.3-4.3"/>
        </svg>
        <input type="search" name="q" aria-label="Buscar canciones, artistas o álbumes" placeholder="Busca canciones, artistas o álbumes" value={searchQuery} />
      </form>
    {/if}

    <div class="actions">
      <button class="theme-btn" onclick={toggleTheme} aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}>
        {#if isDark}
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="5"/>
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
          </svg>
        {:else}
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
          </svg>
        {/if}
      </button>
      {#if user}
        <span class="user">
          <span class="avatar" aria-hidden="true">{initialOf(user.name)}</span>
          <span class="name">{user.name}</span>
        </span>
        <button class="btn" type="button" onclick={signOut} disabled={signingOut}>Cerrar sesión</button>
      {:else}
        <a class="btn" href={signIn}>Iniciar sesión</a>
      {/if}
      {#if signOutError}
        <p class="sign-out-error" role="alert">{signOutError}</p>
      {/if}
    </div>
  </div>
</header>

<style>
  .header {
    background: var(--bg-card);
    border-bottom: 1px solid var(--border);
    position: sticky;
    top: 0;
    z-index: 100;
  }

  .bar {
    max-width: 1240px;
    margin: 0 auto;
    padding: 12px 20px;
    display: flex;
    align-items: center;
    gap: 24px;
  }

  .logo {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    font-weight: 700;
    font-size: 1.2rem;
    color: var(--text-primary);
    text-decoration: none;
    white-space: nowrap;
  }

  .nav {
    display: flex;
    gap: 4px;
  }

  .nav a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 0.9rem;
    font-weight: 500;
    color: var(--text-secondary);
    text-decoration: none;
  }

  .nav a:hover {
    background: var(--bg);
    color: var(--text-primary);
  }

  .nav a[aria-current="page"] {
    color: var(--primary-text);
    background: var(--accent-bg);
  }

  .search-bar {
    flex: 1;
    max-width: 480px;
    margin-left: auto;
    position: relative;
    display: flex;
    align-items: center;
  }

  .search-icon {
    position: absolute;
    left: 14px;
    color: var(--text-tertiary);
    pointer-events: none;
  }

  .search-bar input {
    width: 100%;
    min-height: 44px;
    padding: 10px 16px 10px 42px;
    border: 1px solid var(--border-strong);
    border-radius: 24px;
    background: var(--bg-card);
    font: inherit;
    font-size: 0.9rem;
    color: var(--text-primary);
  }

  .search-bar input:focus {
    border-color: var(--primary-text);
  }

  .search-bar input::placeholder {
    color: var(--text-tertiary);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-left: auto;
  }

  .search-bar + .actions {
    margin-left: 0;
  }

  .theme-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    background: none;
    border: 1px solid var(--border);
    border-radius: 24px;
    color: var(--text-secondary);
    cursor: pointer;
  }

  .theme-btn:hover {
    background: var(--bg);
    color: var(--text-primary);
  }

  .btn {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 8px 20px;
    border: 1px solid var(--primary-text);
    border-radius: 24px;
    background: transparent;
    color: var(--primary-text);
    font-size: 0.88rem;
    font-weight: 500;
    white-space: nowrap;
    text-decoration: none;
  }

  .btn:hover {
    background: var(--primary);
    border-color: var(--primary);
    color: #fff;
  }

  button.btn {
    font: inherit;
    font-size: 0.88rem;
    font-weight: 500;
    cursor: pointer;
  }

  button.btn:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .user {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .name {
    max-width: 14ch;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.88rem;
    font-weight: 500;
    color: var(--text-primary);
  }

  .sign-out-error {
    margin: 0;
    font-size: 0.83rem;
    color: var(--danger);
  }

  .avatar {
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--primary);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 600;
    font-size: 0.85rem;
  }

  /* Tablets: logo and buttons, then navigation and search on a second row. The bar is
     taller here, so it scrolls away instead of staying on top. */
  @media (max-width: 900px) {
    .header {
      position: static;
    }
    .bar {
      flex-wrap: wrap;
      gap: 4px 12px;
      padding: 8px 16px 12px;
    }
    /* Ends the first row after the buttons. */
    .bar::after {
      content: "";
      order: 3;
      flex-basis: 100%;
      height: 0;
    }
    .actions,
    .search-bar + .actions {
      margin-left: auto;
      gap: 8px;
    }
    .nav {
      order: 4;
    }
    .search-bar {
      order: 5;
      max-width: none;
    }
  }

  /* Phones: navigation, then search, each on its own row. */
  @media (max-width: 760px) {
    /* Only the initial; the name stays for screen readers. */
    .name {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .nav {
      width: 100%;
    }
    .search-bar {
      flex-basis: 100%;
      margin-left: 0;
    }
  }

  /* app.css pads the body 12px on phones; the bar still spans the whole width. */
  @media (max-width: 480px) {
    .header {
      margin: 0 -12px;
    }
    .bar {
      padding: 8px 12px 12px;
    }
    .nav a {
      padding: 10px 12px;
    }
    /* "Cerrar sesión" is long: the logo and the buttons still share the first row. */
    .logo {
      gap: 6px;
      font-size: 1.1rem;
    }
    .actions,
    .search-bar + .actions {
      gap: 6px;
    }
    .theme-btn {
      width: 40px;
      height: 40px;
    }
    .avatar {
      width: 36px;
      height: 36px;
    }
    .btn {
      padding: 6px 12px;
    }
  }
</style>
