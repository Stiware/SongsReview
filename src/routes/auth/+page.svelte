<script lang="ts">
  // /auth (S18a): Google only. The server sends signed-in users back already; here the button
  // starts the Google sign-in, which returns through this page so it can say what went wrong
  // or send the user on to `data.back`.
  import { onMount } from "svelte";
  import { base } from "$app/paths";
  import { AUTH_MESSAGES, signInErrorMessage } from "$lib/auth";
  import { backend } from "$lib/backend";

  let { data } = $props();

  // null until known; false when the backend does not offer Google (not set up yet).
  let googleReady = $state<boolean | null>(null);
  let starting = $state(false);
  let failure = $state<string | null>(null);

  const message = $derived(failure ?? data.error ?? (googleReady === false ? AUTH_MESSAGES.notConfigured : null));

  onMount(() => {
    const client = backend();
    if (!client) {
      googleReady = false;
      return;
    }
    client.auth.getMethods().then(({ data: methods, error }) => {
      if (error) {
        // Unknown: let the button try, and explain what comes back.
        googleReady = error.status === 0 ? null : true;
        if (error.status === 0) failure = AUTH_MESSAGES.unreachable;
        return;
      }
      googleReady = !!methods?.social.some((p) => p.id === "google");
    });
  });

  async function continueWithGoogle() {
    const client = backend();
    if (!client) {
      failure = AUTH_MESSAGES.notConfigured;
      return;
    }
    starting = true;
    failure = null;
    const callbackURL = new URL(`${base}/auth`, location.origin);
    callbackURL.searchParams.set("return", data.back);
    const { data: started, error } = await client.auth.signIn.social({
      provider: "google",
      callbackURL: callbackURL.href,
    });
    if (error || !started?.url) {
      failure = signInErrorMessage(error?.code ?? "failed", error?.status) ?? AUTH_MESSAGES.failed;
      if (error?.code === "PROVIDER_NOT_FOUND") googleReady = false;
      starting = false;
      return;
    }
    location.assign(started.url);
  }
</script>

<!-- Back from Google's page may restore this one as it was left, with the button busy. -->
<svelte:window onpageshow={(e) => { if (e.persisted) starting = false; }} />

<svelte:head>
  <title>Iniciar sesión · SongReview</title>
</svelte:head>

<div class="auth-page">
  <div class="auth-card">
    <div class="auth-header">
      <svg class="auth-logo" aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 18V5l12-2v13"/>
        <circle cx="6" cy="18" r="3"/>
        <circle cx="18" cy="16" r="3"/>
      </svg>
      <h1>Iniciar sesión</h1>
      <p>Entra para escribir reseñas y guardar lo que escuchas.</p>
    </div>

    <p id="auth-message" class="message" class:notice={message === AUTH_MESSAGES.notConfigured} role="status">{message ?? ""}</p>

    <button
      class="btn social"
      type="button"
      onclick={continueWithGoogle}
      disabled={starting || googleReady === false}
      aria-describedby={message ? "auth-message" : undefined}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
      {starting ? "Abriendo Google…" : "Continuar con Google"}
    </button>

    <noscript><p class="message">Para iniciar sesión necesitas JavaScript.</p></noscript>

    <p class="toggle"><a href="{base}{data.back}">Ahora no, volver</a></p>
  </div>
</div>

<style>
  .auth-page {
    display: flex;
    justify-content: center;
    padding: 40px 20px;
  }

  .auth-card {
    width: 100%;
    max-width: 420px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 36px;
  }

  .auth-header {
    text-align: center;
    margin-bottom: 28px;
  }

  .auth-logo {
    color: var(--primary-text);
  }

  .auth-header h1 {
    margin: 12px 0 4px;
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .auth-header p {
    margin: 0;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .message {
    margin: 0 0 16px;
    font-size: 0.9rem;
    color: var(--danger);
    text-align: center;
  }

  .message:empty {
    display: none;
  }

  .message.notice {
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--accent-bg);
    color: var(--text-primary);
  }

  .btn.social {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding: 11px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--bg);
    color: var(--text-primary);
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.2s;
  }

  .btn.social:hover:not(:disabled) {
    background: var(--bg-elevated);
  }

  .btn.social:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .toggle {
    text-align: center;
    margin: 20px 0 0;
    font-size: 0.9rem;
  }

  .toggle a {
    color: var(--primary-text);
    font-weight: 500;
  }

  @media (max-width: 480px) {
    .auth-card {
      padding: 24px;
    }
  }
</style>
