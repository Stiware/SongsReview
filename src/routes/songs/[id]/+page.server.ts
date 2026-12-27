import { error } from '@sveltejs/kit';
import { formatDuration, parseSongId } from '$lib/browse';
import { getSong } from '$lib/browse.server';
import { deleteReview, reviewsOf, writeReview } from '$lib/reviews.server';
import type { Actions, PageServerLoad } from './$types';

// /songs/[id]: a saved song by its MusicBrainz id, from the catalog, a saved track list or,
// once reviewed, its works row (S17d, S20d), with its reviews and the review form (S20a).
export const load: PageServerLoad = async ({ params, locals }) => {
	const id = parseSongId(params.id);
	if (!id) error(404, 'Canción no encontrada');
	const [song, reviews] = await Promise.all([getSong(id.mbid), reviewsOf('song', id.mbid, locals)]);
	if (!song) error(404, 'Canción no encontrada');
	const { title, artist, artistHref, album, albumHref, coverUrl, lengthMs } = song;
	return {
		song: { title, artist, artistHref, album, albumHref, coverUrl, duration: formatDuration(lengthMs), genre: null },
		reviews
	};
};

export const actions: Actions = {
	// The visitor sends only which song it is (the address); the server finds the rest (S20c).
	write: (event) => writeReview(event, 'song', async () => parseSongId(event.params.id)?.mbid ?? null),
	delete: (event) => deleteReview(event)
};
