import { error } from '@sveltejs/kit';
import { otherSongs } from '$lib/browse';
import { getArtist } from '$lib/browse.server';
import type { PageServerLoad } from './$types';

// /artists/[slug]: the artist's saved albums, then saved songs whose album is not saved,
// under "Otras canciones", so none is lost (S17c).
export const load: PageServerLoad = async ({ params }) => {
	const found = await getArtist(params.slug.normalize('NFC'));
	if (!found) error(404, 'Artista no encontrado');
	return { artist: found.artist, albums: found.albums, others: otherSongs(found.songs, found.albums) };
};
