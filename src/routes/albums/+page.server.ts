import { error } from '@sveltejs/kit';
import { parsePage } from '$lib/browse';
import { listAlbums, mostReviewedAlbums } from '$lib/browse.server';
import type { PageServerLoad } from './$types';

// /albums[?page=N]: the most reviewed albums on the first page (S22b), then saved albums, most
// listened first, 48 per page (S17a). The reviewed part failing leaves the rest in place.
export const load: PageServerLoad = async ({ url }) => {
	const page = parsePage(url.searchParams.get('page'));
	if (page === null) error(404, 'Álbum no encontrado');
	const [result, reviewed] = await Promise.all([
		listAlbums(page),
		page === 1 ? mostReviewedAlbums() : Promise.resolve({ albums: [], unavailable: false })
	]);
	if (!result) error(404, 'Álbum no encontrado');
	return { ...result, reviewed: reviewed.albums, reviewedUnavailable: reviewed.unavailable };
};
