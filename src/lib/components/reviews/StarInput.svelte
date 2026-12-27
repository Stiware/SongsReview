<script lang="ts">
  // A 1 to 5 rating as real radio buttons styled as stars (S20a): arrow keys move between them,
  // screen readers read "N estrellas", and the chosen value shows in words. The stars and the words
  // follow the checked radio through CSS, so they work without JavaScript too.
  import { ratingText } from "$lib/format";
  import { RATINGS } from "$lib/reviews";

  let {
    value = "",
    error = null,
    errorId
  }: { value?: string; error?: string | null; errorId: string } = $props();

  // Starts from the form's value; the radios then change it.
  let selected = $derived(value);
</script>

<fieldset class="star-input" aria-describedby={error ? errorId : undefined}>
  <legend>Tu calificación</legend>
  <div class="row">
    {#each RATINGS as n (n)}
      <label class="star">
        <input type="radio" name="rating" value={String(n)} bind:group={selected} required />
        <span class="glyph" aria-hidden="true">★</span>
        <span class="sr">{n} {n === 1 ? "estrella" : "estrellas"}</span>
      </label>
    {/each}
    <span class="value" aria-hidden="true">
      <span class="v0">Sin calificación</span>
      {#each RATINGS as n (n)}<span class="v{n}">{ratingText(n)}</span>{/each}
    </span>
  </div>
  {#if error}<p class="error" id={errorId}>{error}</p>{/if}
</fieldset>

<style>
  .star-input {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }

  legend {
    padding: 0;
    margin-bottom: 6px;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px;
  }

  .star {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 8px;
    cursor: pointer;
  }

  .star input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }

  .glyph {
    font-size: 2rem;
    line-height: 1;
    color: var(--border-strong);
    transition: color 0.2s;
  }

  .star:has(input:focus-visible) {
    outline: 2px solid var(--primary-light);
    outline-offset: 2px;
  }

  .row:has(input[value="1"]:checked) .star:nth-of-type(-n + 1) .glyph,
  .row:has(input[value="2"]:checked) .star:nth-of-type(-n + 2) .glyph,
  .row:has(input[value="3"]:checked) .star:nth-of-type(-n + 3) .glyph,
  .row:has(input[value="4"]:checked) .star:nth-of-type(-n + 4) .glyph,
  .row:has(input[value="5"]:checked) .star:nth-of-type(-n + 5) .glyph {
    color: var(--star);
  }

  .value {
    margin-left: 10px;
    font-size: 0.9rem;
    color: var(--text-secondary);
  }

  .value > span {
    display: none;
  }

  .value .v0 {
    display: inline;
  }

  .row:has(input:checked) .value .v0 {
    display: none;
  }

  .row:has(input[value="1"]:checked) .value .v1,
  .row:has(input[value="2"]:checked) .value .v2,
  .row:has(input[value="3"]:checked) .value .v3,
  .row:has(input[value="4"]:checked) .value .v4,
  .row:has(input[value="5"]:checked) .value .v5 {
    display: inline;
  }

  .error {
    margin: 6px 0 0;
    font-size: 0.85rem;
    color: var(--danger);
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .glyph {
      transition: none;
    }
  }
</style>
