<script lang="ts">
  import { base } from "$app/paths";
  import { page } from "$app/state";

  // 404, 503 and other error pages, in the existing "not found" style. `missing` and `nothing`
  // name what was not found ("Álbum no encontrado", "No hay ningún álbum en esta dirección.").
  let {
    missing = "Página no encontrada",
    nothing = "No hay nada en esta dirección. Puede que el enlace esté mal o que la página ya no exista.",
    back = "/",
    backLabel = "Volver al inicio"
  }: { missing?: string; nothing?: string; back?: string; backLabel?: string } = $props();

  const notFound = $derived(page.status === 404);
  const unavailable = $derived(page.status === 503);
  const title = $derived(notFound ? missing : unavailable ? "El catálogo no está disponible" : "Algo salió mal");
  // Only our own 503 messages are Spanish sentences meant for visitors.
  const text = $derived(
    notFound
      ? nothing
      : unavailable
        ? (page.error?.message ?? "Vuelve a intentarlo en unos segundos.")
        : "No pudimos mostrar esta página. Vuelve a intentarlo en unos segundos."
  );
</script>

<svelte:head>
  <title>{title} · SongReview</title>
</svelte:head>

<div class="not-found">
  <h1>{title}</h1>
  <p>{text}</p>
  <a href="{base}{back}">{backLabel}</a>
</div>

<style>
  .not-found {
    text-align: center;
    padding: 60px 20px;
  }

  h1 {
    color: var(--text-primary);
  }

  p {
    margin: 0 0 16px;
    color: var(--text-secondary);
  }
</style>
