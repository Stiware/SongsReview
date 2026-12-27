import { json } from '@sveltejs/kit';
import { searchCatalog } from '$lib/server/musicbrainz';
import type { RequestHandler } from './$types';

// GET /api/search?q=&kind=song|album (S12a). Public until T3.
export const GET: RequestHandler = async ({ url }) => {
	const out = await searchCatalog(url.searchParams.get('q'), url.searchParams.get('kind'));
	const headers = { 'cache-control': 'no-store' };
	return out.ok
		? json({ items: out.items }, { headers })
		: json({ message: out.message }, { status: out.status, headers });
};
