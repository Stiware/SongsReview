import { json } from '@sveltejs/kit';
import { mayLookUp, searchMusic } from '$lib/server/catalog';
import type { RequestHandler } from './$types';

// GET /api/search?q=&kind=song|album[&more=1][&saved=1] (S12a, S14d). Our database first;
// `more=1` also runs the full MusicBrainz search and adds what is missing. `saved=1` (results
// while typing) searches our database only, never MusicBrainz: no match is 200 with an empty
// list, a database failure or timeout is 503. It wins over `more=1`. Public until T3.
export const GET: RequestHandler = async (event) => {
	const { url } = event;
	const out = await searchMusic(url.searchParams.get('q'), url.searchParams.get('kind'), {
		more: url.searchParams.get('more') === '1',
		allow: () => mayLookUp(event),
		saved: url.searchParams.get('saved') === '1'
	});
	const headers = { 'cache-control': 'no-store' };
	return out.ok
		? json({ items: out.items, source: out.source, warning: out.warning }, { headers })
		: json({ message: out.message }, { status: out.status, headers });
};
