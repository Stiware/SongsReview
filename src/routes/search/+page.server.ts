import { mayLookUp, searchMusic } from '$lib/server/catalog';
import type { MusicSearchOutcome } from '$lib/server/search';
import { MESSAGES, normalizeQuery } from '$lib/server/musicbrainz';
import type { PageServerLoad } from './$types';

const LIMIT = 12;

function search(q: string, kind: 'song' | 'album', more: boolean, allow: () => Promise<boolean>): Promise<MusicSearchOutcome> {
	return searchMusic(q, kind, { more, limit: LIMIT, allow });
}

// /search?q=...[&more=1] lists songs and albums (S12d), from our database first (S14).
// Each kind has its own outcome, so one failing kind does not hide the other. Client-side
// navigations get streamed promises (loading state); full page loads, with or without
// JavaScript, wait.
export const load: PageServerLoad = async (event) => {
	const { url, isDataRequest, setHeaders } = event;
	const allow = () => mayLookUp(event);
	setHeaders({ 'cache-control': 'no-store' });
	const q = (url.searchParams.get('q') ?? '').trim();
	const more = url.searchParams.get('more') === '1';
	if (q === '') return { state: 'empty' as const, q, more };
	if (normalizeQuery(q) === null) return { state: 'invalid' as const, q, more, message: MESSAGES.query };

	const songs = search(q, 'song', more, allow);
	const albums = search(q, 'album', more, allow);
	if (isDataRequest) return { state: 'search' as const, q, more, songs, albums };
	return { state: 'search' as const, q, more, songs: await songs, albums: await albums };
};
