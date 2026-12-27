<script lang="ts">
  // Reviews of a song or album (S20a-S20d): the form, the reader's own review first with
  // "Editar" and "Eliminar", then everyone's, newest first. Forms are SvelteKit form actions that
  // also work without JavaScript; editing (`?edit`) and confirming a delete (`?delete=<id>`) are
  // plain links, so they work without it too. Text is shown as text, line breaks kept.
  import { enhance } from "$app/forms";
  import { base } from "$app/paths";
  import { page } from "$app/state";
  import { signInHref } from "$lib/auth";
  import Stars from "$lib/components/home/Stars.svelte";
  import { countText, formatAverage, formatNumber } from "$lib/format";
  import { MAX_REVIEW_LENGTH, REVIEW_MESSAGES, textLength, type ReviewView } from "$lib/reviews";
  import StarInput from "./StarInput.svelte";

  interface Reviews {
    reviews: ReviewView[];
    count: number;
    average: number | null;
    unavailable: boolean;
  }
  interface FormResult {
    action: "write" | "delete";
    message: string;
    errors?: { rating?: string; body?: string };
    values?: { rating: string; body: string };
    review?: string;
  }

  let { reviews, form, title }: { reviews: Reviews; form: FormResult | null | undefined; title: string } = $props();

  const id = $props.id();
  const user = $derived(page.data.user as { id: string; name: string } | null);
  const path = $derived(page.url.pathname);
  const mine = $derived(reviews.reviews.find((r) => r.mine) ?? null);
  const writeResult = $derived(form?.action === "write" ? form : null);
  const deleteResult = $derived(form?.action === "delete" ? form : null);
  const editing = $derived(page.url.searchParams.has("edit") || !!writeResult);
  // Without the list we can't tell whether the reader has a review: no blank form then.
  const showForm = $derived((!!user && !reviews.unavailable && (!mine || editing)) || !!writeResult?.values);
  // Saving again after "you already reviewed this" replaces it, even if the list is still old.
  const replacing = $derived(!!mine || writeResult?.message === REVIEW_MESSAGES.exists);
  // Plain strings, so reading the page data again does not undo what is being typed.
  const savedRating = $derived(writeResult?.values?.rating ?? (mine ? String(mine.rating) : ""));
  const savedBody = $derived(writeResult?.values?.body ?? mine?.body ?? "");
  const confirming = $derived.by(() => {
    const target = Number(page.url.searchParams.get("delete"));
    return reviews.reviews.find((r) => r.id === target && r.canDelete) ?? null;
  });

  // Starts from the form's value; typing then changes it.
  let body = $derived(savedBody);
  const length = $derived(textLength(body.replace(/\r\n?/g, "\n").trim()));

  let confirmBox: HTMLElement | undefined = $state();
  $effect(() => {
    if (confirming && confirmBox) confirmBox.focus();
  });
</script>

<section class="reviews" id="reviews" aria-labelledby="{id}-title">
  <div class="head">
    <h2 id="{id}-title">Reseñas</h2>
    {#if reviews.average !== null}
      <p class="summary">
        <Stars rating={Math.round(reviews.average)} />
        <span><strong>{formatAverage(reviews.average)}</strong> de promedio en {countText(reviews.count, "review")}</span>
      </p>
    {/if}
  </div>

  {#if confirming}
    <div class="confirm" id="confirm-delete" role="group" aria-labelledby="{id}-confirm" tabindex="-1" bind:this={confirmBox}>
      <p id="{id}-confirm"><strong>¿Eliminar {confirming.mine ? "tu reseña" : `la reseña de ${confirming.author}`}?</strong> No se puede deshacer.</p>
      <div class="buttons">
        <form method="POST" action="?/delete" use:enhance>
          <input type="hidden" name="review" value={confirming.id} />
          <button class="btn danger" type="submit">Eliminar reseña</button>
        </form>
        <a class="btn" href="{path}#reviews">Cancelar</a>
      </div>
    </div>
  {/if}

  {#if deleteResult}
    <p class="message" role="alert">{deleteResult.message}</p>
  {/if}

  {#if showForm}
    <form class="write" id="review-form" method="POST" action="?/write" use:enhance>
      <h3>{mine ? "Edita tu reseña" : `Escribe una reseña de ${title}`}</h3>
      {#if writeResult}
        <p class="message" role="alert">
          {writeResult.message}
          {#if !user}<a href={base + signInHref(path)}>Iniciar sesión</a>{/if}
        </p>
      {/if}
      {#if replacing}<input type="hidden" name="edit" value="1" />{/if}
      <StarInput value={savedRating} error={writeResult?.errors?.rating ?? null} errorId="{id}-rating-error" />
      <label class="label" for="{id}-body">Tu reseña</label>
      <textarea
        id="{id}-body"
        name="body"
        rows="5"
        required
        bind:value={body}
        aria-invalid={writeResult?.errors?.body ? "true" : undefined}
        aria-describedby="{id}-count{writeResult?.errors?.body ? ` ${id}-body-error` : ''}"
      ></textarea>
      <p class="count" class:over={length > MAX_REVIEW_LENGTH} id="{id}-count">{formatNumber(length)} / {formatNumber(MAX_REVIEW_LENGTH)} caracteres</p>
      {#if writeResult?.errors?.body}<p class="error" id="{id}-body-error">{writeResult.errors.body}</p>{/if}
      <div class="buttons">
        <button class="btn primary" type="submit">{mine ? "Guardar cambios" : "Publicar reseña"}</button>
        {#if mine}<a class="btn" href="{path}#reviews">Cancelar</a>{/if}
      </div>
    </form>
  {:else if !user}
    <p class="cta"><a class="btn primary" href={base + signInHref(path)}>Inicia sesión para escribir una reseña</a></p>
  {/if}

  {#if reviews.unavailable}
    <p class="empty" role="status">No pudimos cargar las reseñas. Vuelve a intentarlo en unos segundos.</p>
  {:else if reviews.reviews.length === 0}
    <p class="empty">Todavía no hay reseñas.{#if user}{" "}¡Escribe la primera!{/if}</p>
  {:else}
    <ul class="list">
      {#each reviews.reviews as review (review.id)}
        <li>
          <article class="review" class:mine={review.mine} aria-label={review.mine ? "Tu reseña" : `Reseña de ${review.author}`}>
            <header>
              <span class="avatar" aria-hidden="true">{review.initial}</span>
              <span class="who">
                <strong>{review.author}</strong>{#if review.mine}<span class="tag">Tu reseña</span>{/if}
                <span class="date"><time datetime={review.iso}>{review.when}</time>{#if review.edited} · editada{/if}</span>
              </span>
              <Stars rating={review.rating} />
            </header>
            <p class="body">{review.body}</p>
            {#if review.mine || review.canDelete}
              <div class="tools">
                {#if review.mine}<a href="{path}?edit=1#review-form">Editar<span class="sr">{" "}tu reseña</span></a>{/if}
                {#if review.canDelete}<a href="{path}?delete={review.id}#confirm-delete">Eliminar<span class="sr">{" "}{review.mine ? "tu reseña" : `la reseña de ${review.author}`}</span></a>{/if}
              </div>
            {/if}
          </article>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .reviews {
    margin-top: 32px;
  }

  /* `#reviews`, `?edit` and `?delete` land below the sticky header, not under it. */
  .reviews,
  .write,
  .confirm {
    scroll-margin-top: 88px;
  }

  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 16px;
  }

  h2 {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  h3 {
    margin: 0 0 12px;
    font-size: 1rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .summary {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .write,
  .confirm,
  .review {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 16px;
  }

  .write,
  .confirm {
    margin-bottom: 16px;
  }

  .confirm {
    border-color: var(--danger);
  }

  .confirm p {
    margin: 0 0 12px;
    color: var(--text-primary);
  }

  .label {
    display: block;
    margin: 16px 0 6px;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  textarea {
    display: block;
    box-sizing: border-box;
    width: 100%;
    min-height: 120px;
    padding: 10px 12px;
    border: 1px solid var(--border-strong);
    border-radius: 10px;
    background: var(--bg-card);
    color: var(--text-primary);
    font: inherit;
    font-size: 0.95rem;
    line-height: 1.5;
    resize: vertical;
  }

  textarea[aria-invalid="true"] {
    border-color: var(--danger);
  }

  .count {
    margin: 6px 0 0;
    font-size: 0.8rem;
    color: var(--text-tertiary);
  }

  .count.over,
  .error,
  .message {
    color: var(--danger);
  }

  .error {
    margin: 6px 0 0;
    font-size: 0.85rem;
  }

  .message {
    margin: 0 0 12px;
    font-size: 0.9rem;
  }

  .message a {
    margin-left: 4px;
    color: var(--primary-text);
  }

  .buttons {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 16px;
  }

  .confirm .buttons {
    margin-top: 0;
  }

  .confirm form {
    margin: 0;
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
    font: inherit;
    font-size: 0.88rem;
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
  }

  .btn:hover {
    text-decoration: none;
  }

  .btn.primary {
    background: var(--primary);
    border-color: var(--primary);
    color: #fff;
  }

  .btn.primary:hover {
    background: var(--primary-hover);
  }

  .btn.danger {
    border-color: var(--danger);
    color: var(--danger);
  }

  .btn.danger:hover {
    background: var(--danger);
    color: var(--bg-card);
  }

  .cta {
    margin: 0 0 16px;
  }

  .empty {
    margin: 0;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .review.mine {
    border-color: var(--primary-light);
  }

  .review header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }

  .avatar {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: var(--primary);
    color: #fff;
    font-size: 0.85rem;
    font-weight: 600;
  }

  .who {
    flex: 1;
    min-width: 0;
    font-size: 0.9rem;
    color: var(--text-primary);
    overflow-wrap: anywhere;
  }

  .tag {
    display: inline-block;
    white-space: nowrap;
    margin-left: 8px;
    padding: 2px 8px;
    border-radius: 20px;
    background: var(--accent-bg);
    color: var(--primary-text);
    font-size: 0.75rem;
    font-weight: 500;
  }

  .date {
    display: block;
    font-size: 0.78rem;
    color: var(--text-tertiary);
  }

  .body {
    margin: 0;
    font-size: 0.95rem;
    line-height: 1.55;
    color: var(--text-secondary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .tools {
    display: flex;
    gap: 16px;
    margin-top: 12px;
    font-size: 0.88rem;
  }

  .tools a {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
    color: var(--primary-text);
    font-weight: 500;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
