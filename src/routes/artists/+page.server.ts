import { error } from '@sveltejs/kit';
import { parsePage } from '$lib/browse';
import { listArtists } from '$lib/browse.server';
import type { PageServerLoad } from './$types';

// /artists[?page=N]: one entry per artist of the saved catalog, most listened first (S17b).
export const load: PageServerLoad = async ({ url }) => {
	const page = parsePage(url.searchParams.get('page'));
	if (page === null) error(404, 'Artist not found');
	const result = await listArtists(page);
	if (!result) error(404, 'Artist not found');
	return result;
};
