import { MESSAGES, normalizeQuery, searchCatalog } from '$lib/server/musicbrainz';
import type { SearchOutcome } from '$lib/server/musicbrainz';
import type { PageServerLoad } from './$types';

const LIMIT = 12;

async function search(q: string, kind: 'song' | 'album'): Promise<SearchOutcome> {
	const out = await searchCatalog(q, kind);
	return out.ok ? { ...out, items: out.items.slice(0, LIMIT) } : out;
}

// /search?q=... lists songs and albums from MusicBrainz (S12d). Each kind has its own
// outcome, so one failing kind does not hide the other. Client-side navigations get
// streamed promises (loading state); full page loads, with or without JavaScript, wait.
export const load: PageServerLoad = async ({ url, isDataRequest, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const q = (url.searchParams.get('q') ?? '').trim();
	if (q === '') return { state: 'empty' as const, q };
	if (normalizeQuery(q) === null) return { state: 'invalid' as const, q, message: MESSAGES.query };

	const songs = search(q, 'song');
	const albums = search(q, 'album');
	if (isDataRequest) return { state: 'search' as const, q, songs, albums };
	return { state: 'search' as const, q, songs: await songs, albums: await albums };
};
