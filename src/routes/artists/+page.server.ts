import { error } from '@sveltejs/kit';
import { parsePage } from '$lib/browse';
import { listArtists, mostReviewedArtists } from '$lib/browse.server';
import type { PageServerLoad } from './$types';

// /artists[?page=N]: the most reviewed artists on the first page (S22b), then one entry per
// artist of the saved catalog, most listened first (S17b). The reviewed part failing leaves
// the rest in place.
export const load: PageServerLoad = async ({ url }) => {
	const page = parsePage(url.searchParams.get('page'));
	if (page === null) error(404, 'Artista no encontrado');
	const [result, reviewed] = await Promise.all([
		listArtists(page),
		page === 1 ? mostReviewedArtists() : Promise.resolve({ artists: [], unavailable: false })
	]);
	if (!result) error(404, 'Artista no encontrado');
	return { ...result, reviewed: reviewed.artists, reviewedUnavailable: reviewed.unavailable };
};
