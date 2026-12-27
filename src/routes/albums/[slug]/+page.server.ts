import { error, redirect } from '@sveltejs/kit';
import { base } from '$app/paths';
import type { TrackState } from '$lib/browse';
import { fetchTracks, getAlbum, knownTracks } from '$lib/browse.server';
import type { PageServerLoad } from './$types';

// /albums/[slug]: an album with its songs (S17c) and its full track list (S17h).
// A saved list is read from our database. Without one, client navigations stream the
// MusicBrainz lookup; a full page load answers at once with the saved songs ("pending")
// and the page then asks for the list (`invalidate('app:album-tracks')`), or, without
// JavaScript, through the `?tracks=1` link, which waits for it.
export const load: PageServerLoad = async ({ params, url, isDataRequest, depends }) => {
	depends('app:album-tracks');
	const found = await getAlbum(params.slug);
	if (!found) error(404, 'Album not found');
	if (found.redirect) redirect(308, `${base}${found.redirect}${url.search}`);

	const { album, songs, tracks: saved } = found;
	let tracks: TrackState | Promise<TrackState>;
	if (saved.length > 0) tracks = { status: 'ok', tracks: saved };
	else if (isDataRequest) tracks = fetchTracks(album.mbid);
	else if (url.searchParams.has('tracks')) tracks = await fetchTracks(album.mbid);
	else tracks = knownTracks(album.mbid) ?? { status: 'pending' };

	return { album, songs, tracks };
};
