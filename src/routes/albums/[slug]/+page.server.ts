import { error, redirect } from '@sveltejs/kit';
import { base } from '$app/paths';
import type { TrackState } from '$lib/browse';
import { fetchTracks, findAlbum, getAlbum, knownTracks } from '$lib/browse.server';
import { deleteReview, reviewsOf, writeReview } from '$lib/reviews.server';
import type { Actions, PageServerLoad } from './$types';

// /albums/[slug]: an album with its songs (S17c), its full track list (S17h) and its reviews
// with the review form (S20a).
// A saved list is read from our database. Without one, client navigations stream the
// MusicBrainz lookup; a full page load answers at once with the saved songs ("pending")
// and the page then asks for the list (`invalidate('app:album-tracks')`), or, without
// JavaScript, through the `?tracks=1` link, which waits for it.
export const load: PageServerLoad = async ({ params, url, isDataRequest, depends, locals }) => {
	depends('app:album-tracks');
	const found = await getAlbum(params.slug);
	if (!found) error(404, 'Álbum no encontrado');
	if (found.redirect) redirect(308, `${base}${found.redirect}${url.search}`);

	const { album, songs, tracks: saved } = found;
	const reviews = reviewsOf('album', album.mbid, locals);
	let tracks: TrackState | Promise<TrackState>;
	if (saved.length > 0) tracks = { status: 'ok', tracks: saved };
	else if (isDataRequest) tracks = fetchTracks(album.mbid);
	else if (url.searchParams.has('tracks')) tracks = await fetchTracks(album.mbid);
	else tracks = knownTracks(album.mbid) ?? { status: 'pending' };

	return { album, songs, tracks, reviews: await reviews };
};

export const actions: Actions = {
	// The visitor sends only which album it is (the address); the server finds the rest (S20c).
	write: (event) => writeReview(event, 'album', async () => (await findAlbum(event.params.slug))?.mbid ?? null),
	delete: (event) => deleteReview(event)
};
