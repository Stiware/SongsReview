import { error } from '@sveltejs/kit';
import { parsePage } from '$lib/browse';
import { listAlbums } from '$lib/browse.server';
import type { PageServerLoad } from './$types';

// /albums[?page=N]: saved albums, most listened first, 48 per page (S17a).
export const load: PageServerLoad = async ({ url }) => {
	const page = parsePage(url.searchParams.get('page'));
	if (page === null) error(404, 'Album not found');
	const result = await listAlbums(page);
	if (!result) error(404, 'Album not found');
	return result;
};
