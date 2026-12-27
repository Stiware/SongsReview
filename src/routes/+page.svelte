<script lang="ts">
  import ReviewJournal from "$lib/components/home/ReviewJournal.svelte";
  import SearchFirst from "$lib/components/home/SearchFirst.svelte";

  let { data } = $props();
</script>

<svelte:head>
  <title>SongReview</title>
</svelte:head>

{#if data.view === "journal"}
  <ReviewJournal reviews={data.reviews} reviewOfTheDay={data.reviewOfTheDay} />
{:else}
  <SearchFirst reviews={data.reviews} />
{/if}
