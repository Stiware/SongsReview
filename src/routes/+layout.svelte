<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import { browser } from "$app/environment";
  import { invalidateAll } from "$app/navigation";
  import { page } from "$app/state";
  import { backend } from "$lib/backend";
  import Header from "../lib/components/Header.svelte";

  let { children } = $props();

  // Deployed (token mode), Google sends the browser back to the site's root with a single-use
  // code that the client spends as it is created, so every page creates it (S18b). After that
  // exchange the page data is read again, so the header and the home show the new session.
  // Read before any page mounts: a page may create the client, which cleans the address.
  const returning = browser && /[?&]amplifygen3_(code|resume)=/.test(location.search);
  onMount(() => {
    const client = backend();
    if (!client || !returning) return;
    client.auth.getSession().then(({ data }) => {
      if ((data.session?.user.id ?? null) !== (page.data.user?.id ?? null)) invalidateAll();
    });
  });

  let systemDark = $state(false);

  $effect(() => {
    const stored = (function() {
      try { return localStorage.getItem("theme"); } catch {}
    })();

    if (!stored) {
      const mq = matchMedia("(prefers-color-scheme: dark)");
      systemDark = mq.matches;
      document.documentElement.classList.toggle("dark", mq.matches);

      const onChange = (e: MediaQueryListEvent) => {
        const storedNow = (function() {
          try { return localStorage.getItem("theme"); } catch {}
        })();
        if (!storedNow) {
          systemDark = e.matches;
          document.documentElement.classList.toggle("dark", e.matches);
        }
      };
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
  });
</script>

<div class="app-container">
  <Header />
  <main class="content-area">
    {@render children()}
  </main>
</div>

<style>
  .app-container {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }

  .content-area {
    flex-grow: 1;
    padding: 20px;
    max-width: 1240px;
    margin: 0 auto;
    width: 100%;
    background: var(--bg);
  }
</style>
