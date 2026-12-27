import { error } from '@sveltejs/kit';
import { formatDuration, parseSongId, releaseGroupFromCover } from '$lib/browse';
import { getSong, sampleLinks } from '$lib/browse.server';
import { getRelativeTime, reviews, songs } from '$lib/stores/mockData';
import type { PageServerLoad } from './$types';

// /songs/[id]: a number opens a sample song (the home links to them until T5); a
// MusicBrainz id opens a saved song, from the catalog or a saved track list (S17d).
export const load: PageServerLoad = async ({ params }) => {
	const id = parseSongId(params.id);
	if (!id) error(404, 'Song not found');

	if ('sample' in id) {
		const sample = songs.find((s) => s.id === id.sample);
		if (!sample) error(404, 'Song not found');
		const links = await sampleLinks(sample.artistSlug, sample.albumSlug, releaseGroupFromCover(sample.coverUrl));
		// Dates are formatted here, once, so the server and the browser render the same text.
		const sampleReviews = reviews
			.filter((r) => r.songId === sample.id)
			.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
			.map((r) => ({ id: r.id, author: r.author, rating: r.rating, text: r.text, when: getRelativeTime(r.createdAt) }));
		return {
			song: {
				title: sample.title,
				artist: sample.artist,
				artistHref: links.artistHref,
				album: sample.album,
				albumHref: links.albumHref,
				coverUrl: sample.coverUrl,
				duration: sample.duration,
				genre: sample.genre
			},
			reviews: sampleReviews
		};
	}

	const song = await getSong(id.mbid);
	if (!song) error(404, 'Song not found');
	const { title, artist, artistHref, album, albumHref, coverUrl, lengthMs } = song;
	return {
		song: { title, artist, artistHref, album, albumHref, coverUrl, duration: formatDuration(lengthMs), genre: null },
		reviews: []
	};
};
