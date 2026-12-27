// Database-first search (S14), with a fake store and a stubbed MusicBrainz: no network.
// Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MESSAGES, USER_AGENT, type SearchKind } from '../../src/lib/server/musicbrainz.ts';
import {
	DB_TIMEOUT_MS,
	LIMITED,
	SAVED_UNAVAILABLE,
	createSearch,
	type SavedItem,
	type SearchResult,
	type SearchStore
} from '../../src/lib/server/search.ts';

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const album = (mbid: string, title: string, artist: string, reviewCount = 0, averageRating: number | null = null): SearchResult => ({
	mbid,
	kind: 'album',
	title,
	artist,
	album: null,
	coverUrl: `https://coverartarchive.org/release-group/${mbid}/front-250`,
	reviewCount,
	averageRating
});

const group = (id: string, title: string, artist: string) => ({
	id,
	title,
	'primary-type': 'Album',
	'artist-credit': [{ name: artist, joinphrase: '', artist: { id: `artist-${artist}`, name: artist } }]
});

type Find = (query: string, kind: SearchKind, limit: number, signal: AbortSignal) => Promise<SearchResult[]>;
type Save = (kind: SearchKind, items: SavedItem[]) => Promise<void>;

/** MusicBrainz answers `groups` (with listen counts `counts`); the store answers `find`. */
function world(opts: {
	find?: Find;
	save?: Save;
	saveWaitMs?: number;
	groups?: ReturnType<typeof group>[];
	counts?: Record<string, number>;
	mbStatus?: number;
	lbStatus?: number;
	dbTimeoutMs?: number;
	noStore?: boolean;
}) {
	let t = 0;
	const mbCalls: { url: URL; at: number; userAgent: string | null }[] = [];
	const finds: { query: string; kind: SearchKind; limit: number; signal: AbortSignal }[] = [];
	const saves: { kind: SearchKind; items: SavedItem[] }[] = [];
	const problems: unknown[] = [];
	const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
		const url = new URL(String(input));
		if (url.hostname === 'musicbrainz.org') {
			mbCalls.push({ url, at: t, userAgent: new Headers(init?.headers).get('user-agent') });
			if (opts.mbStatus) return json({}, opts.mbStatus);
			const list = opts.groups ?? [];
			return json({ count: list.length, 'release-groups': list });
		}
		if (url.hostname === 'api.listenbrainz.org') {
			if (opts.lbStatus) return json({}, opts.lbStatus);
			return json(
				Object.entries(opts.counts ?? {}).map(([id, n]) => ({ release_group_mbid: id, total_listen_count: n }))
			);
		}
		throw new Error(`unexpected host ${url.hostname}`);
	}) as typeof globalThis.fetch;
	const store: SearchStore = {
		find(query, kind, limit, signal) {
			finds.push({ query, kind, limit, signal });
			return (opts.find ?? (async () => []))(query, kind, limit, signal);
		},
		save(kind, items) {
			saves.push({ kind, items });
			return (opts.save ?? (async () => {}))(kind, items);
		}
	};
	const search = createSearch({
		saveWaitMs: opts.saveWaitMs,
		report: (cause) => problems.push(cause),
		fetch,
		now: () => t,
		sleep: async (ms: number) => {
			t += ms;
		},
		store: opts.noStore ? null : store,
		dbTimeoutMs: opts.dbTimeoutMs
	});
	return { search, mbCalls, finds, saves, problems };
}

const thriller = album('t1', 'Thriller', 'Michael Jackson', 2, 4.5);
const bad = album('b1', 'Bad', 'Michael Jackson');

test('waits at most 3 seconds for the database', () => {
	assert.equal(DB_TIMEOUT_MS, 3000);
});

test('bad input answers 400 without asking the database or MusicBrainz', async () => {
	const w = world({});
	assert.deepEqual(await w.search.search('   ', 'album'), { ok: false, status: 400, message: MESSAGES.query });
	assert.deepEqual(await w.search.search('x', 'artist'), { ok: false, status: 400, message: MESSAGES.kind });
	assert.equal(w.finds.length, 0);
	assert.equal(w.mbCalls.length, 0);
});

test('a database hit is shown and MusicBrainz is not called', async () => {
	const w = world({ find: async () => [thriller, bad] });
	const out = await w.search.search('  thriller  ', 'album', { limit: 12 });
	assert.deepEqual(out, { ok: true, status: 200, items: [thriller, bad], source: 'database' });
	assert.equal(w.mbCalls.length, 0);
	assert.equal(w.saves.length, 0);
	assert.equal(w.finds.length, 1);
	assert.equal(w.finds[0].query, 'thriller');
	assert.equal(w.finds[0].kind, 'album');
	assert.equal(w.finds[0].limit, 12);
});

test('database results are capped at the limit', async () => {
	const w = world({ find: async () => [thriller, bad] });
	const out = await w.search.search('mj', 'album', { limit: 1 });
	assert.ok(out.ok);
	assert.deepEqual(out.items, [thriller]);
});

test('with no database hit, MusicBrainz is searched and its results are saved with listen counts', async () => {
	const w = world({
		groups: [group('x', 'Off the Wall', 'Michael Jackson'), group('y', 'Off the Wall', 'Tribute Band')],
		counts: { x: 50, y: 900 }
	});
	const out = await w.search.search('off the wall', 'album');
	assert.ok(out.ok);
	assert.equal(out.source, 'musicbrainz');
	assert.deepEqual(out.items.map((i) => i.mbid), ['y', 'x']);
	assert.equal(w.mbCalls.length, 1);
	await new Promise((r) => setImmediate(r));
	assert.equal(w.saves.length, 1);
	assert.equal(w.saves[0].kind, 'album');
	assert.deepEqual(w.saves[0].items.map((i) => [i.mbid, i.listenCount]), [['y', 900], ['x', 50]]);
});

test('results found while ListenBrainz is down are shown but not saved with zero listens (S19e)', async () => {
	for (const lbStatus of [500, 503]) {
		const w = world({ lbStatus, groups: [group('x', 'Off the Wall', 'Michael Jackson')] });
		const out = await w.search.search('off the wall', 'album');
		assert.ok(out.ok);
		assert.deepEqual(out.items.map((i) => i.mbid), ['x']);
		await new Promise((r) => setImmediate(r));
		assert.equal(w.saves.length, 0);
	}
});

test('more=1 runs MusicBrainz and adds only what is missing, without repeats', async () => {
	const w = world({
		find: async () => [thriller, bad],
		groups: [
			group('t1', 'Thriller', 'Michael Jackson'), // same id as a database item
			group('t2', 'thriller', 'michael jackson'), // same title and artist, other id
			group('d1', 'Dangerous', 'Michael Jackson')
		],
		counts: { t1: 3, t2: 2, d1: 1 }
	});
	const out = await w.search.search('michael jackson', 'album', { more: true, limit: 12 });
	assert.ok(out.ok);
	assert.equal(out.source, 'musicbrainz');
	assert.deepEqual(out.items.map((i) => i.mbid), ['t1', 'b1', 'd1']);
	assert.equal(w.mbCalls.length, 1);
	assert.equal(w.finds.length, 1);
});

test('more=1 with an empty or failing database still answers from MusicBrainz', async () => {
	const failing = world({ find: async () => Promise.reject(new Error('down')), groups: [group('d1', 'Dangerous', 'MJ')] });
	const out = await failing.search.search('dangerous', 'album', { more: true });
	assert.ok(out.ok);
	assert.deepEqual(out.items.map((i) => i.mbid), ['d1']);
});

test('a MusicBrainz failure is reported as before', async () => {
	const w = world({ mbStatus: 500 });
	assert.deepEqual(await w.search.search('thriller', 'album'), {
		ok: false,
		status: 502,
		message: MESSAGES.upstream
	});
	assert.equal(w.saves.length, 0);
});

test('a database error falls through to MusicBrainz', async () => {
	const w = world({
		find: async () => {
			throw new Error('connection refused');
		},
		groups: [group('t1', 'Thriller', 'Michael Jackson')]
	});
	const out = await w.search.search('thriller', 'album');
	assert.ok(out.ok);
	assert.equal(out.source, 'musicbrainz');
	assert.deepEqual(out.items.map((i) => i.mbid), ['t1']);
});

test('a database slower than the limit is abandoned and MusicBrainz answers', async () => {
	const w = world({
		find: (_q, _k, _l, signal) => new Promise<SearchResult[]>(() => void signal),
		groups: [group('t1', 'Thriller', 'Michael Jackson')],
		dbTimeoutMs: 20
	});
	const started = performance.now();
	const out = await w.search.search('thriller', 'album');
	assert.ok(performance.now() - started < 1000);
	assert.ok(out.ok);
	assert.deepEqual(out.items.map((i) => i.mbid), ['t1']);
	assert.equal(w.finds[0].signal.aborted, true);
});

test('without a database configured, search goes to MusicBrainz', async () => {
	const w = world({ noStore: true, groups: [group('t1', 'Thriller', 'Michael Jackson')] });
	const out = await w.search.search('thriller', 'album');
	assert.ok(out.ok);
	assert.deepEqual(out.items.map((i) => i.mbid), ['t1']);
});

test('the answer waits for the save, since a deployed server may stop once it has answered', async () => {
	let saved = false;
	const w = world({
		groups: [group('t1', 'Thriller', 'Michael Jackson')],
		save: async () => {
			await new Promise((r) => setTimeout(r, 30));
			saved = true;
		}
	});
	assert.ok((await w.search.search('thriller', 'album')).ok);
	assert.equal(saved, true);
});

test('saving failures are reported, never break the answer and hold it for a limited time', async () => {
	const cases: Save[] = [
		async () => Promise.reject(new Error('write refused')),
		() => {
			throw new Error('sync throw');
		},
		() => new Promise<void>(() => {}) // never settles
	];
	for (const [i, save] of cases.entries()) {
		const w = world({ save, saveWaitMs: 20, groups: [group(`g${i}`, 'Thriller', 'Michael Jackson')] });
		const out = await w.search.search('thriller', 'album');
		assert.equal(w.problems.length, 1, `case ${i}`);
		assert.ok(out.ok, `case ${i}`);
		assert.deepEqual(out.items.map((x) => x.mbid), [`g${i}`], `case ${i}`);
	}
});

test('MusicBrainz items carry no reviews: a count of 0 and a null average', async () => {
	const w = world({ groups: [group('t1', 'Thriller', 'Michael Jackson')] });
	const out = await w.search.search('thriller', 'album');
	assert.ok(out.ok);
	assert.equal(out.items[0].reviewCount, 0);
	assert.equal(out.items[0].averageRating, null);
});

test('more=1 keeps the review counts of database items', async () => {
	const w = world({ find: async () => [thriller], groups: [group('d1', 'Dangerous', 'Michael Jackson')] });
	const out = await w.search.search('michael jackson', 'album', { more: true });
	assert.ok(out.ok);
	assert.deepEqual(out.items.map((i) => [i.mbid, i.reviewCount, i.averageRating]), [['t1', 2, 4.5], ['d1', 0, null]]);
});

// saved=1: our database only, for results while typing.

test('saved=1 answers from the database only, with review counts', async () => {
	const w = world({ find: async () => [thriller, bad], groups: [group('d1', 'Dangerous', 'Michael Jackson')] });
	const out = await w.search.search('thriller', 'album', { saved: true, limit: 12 });
	assert.deepEqual(out, { ok: true, status: 200, items: [thriller, bad], source: 'database' });
	assert.equal(w.mbCalls.length, 0);
});

test('saved=1 with no match answers 200 with an empty list and never calls MusicBrainz', async () => {
	const w = world({ groups: [group('d1', 'Dangerous', 'Michael Jackson')] });
	assert.deepEqual(await w.search.search('dangerous', 'album', { saved: true }), {
		ok: true,
		status: 200,
		items: [],
		source: 'database'
	});
	assert.equal(w.mbCalls.length, 0);
	assert.equal(w.saves.length, 0);
});

test('saved=1 answers 503 when the database fails, is slow or is not configured', async () => {
	const busy = { ok: false, status: 503, message: SAVED_UNAVAILABLE };
	const failing = world({ find: async () => Promise.reject(new Error('down')), groups: [group('d1', 'D', 'M')] });
	assert.deepEqual(await failing.search.search('d', 'album', { saved: true }), busy);
	const slow = world({ find: () => new Promise<SearchResult[]>(() => {}), dbTimeoutMs: 20, groups: [group('d1', 'D', 'M')] });
	assert.deepEqual(await slow.search.search('d', 'album', { saved: true }), busy);
	assert.equal(slow.finds[0].signal.aborted, true);
	const none = world({ noStore: true, groups: [group('d1', 'D', 'M')] });
	assert.deepEqual(await none.search.search('d', 'album', { saved: true }), busy);
	for (const w of [failing, slow, none]) assert.equal(w.mbCalls.length, 0);
});

test('saved=1 wins over more=1', async () => {
	const w = world({ find: async () => [], groups: [group('d1', 'Dangerous', 'Michael Jackson')] });
	const out = await w.search.search('dangerous', 'album', { saved: true, more: true });
	assert.deepEqual(out, { ok: true, status: 200, items: [], source: 'database' });
	assert.equal(w.mbCalls.length, 0);
});

test('saved=1 still validates the query and kind first', async () => {
	const w = world({});
	assert.deepEqual(await w.search.search(' ', 'album', { saved: true }), { ok: false, status: 400, message: MESSAGES.query });
	assert.deepEqual(await w.search.search('x', 'artist', { saved: true }), { ok: false, status: 400, message: MESSAGES.kind });
	assert.equal(w.finds.length, 0);
});

// Other pages' MusicBrainz lookups share the search's queue.

test('a search and a musicbrainzGet share one queue: one request per second', async () => {
	const w = world({ groups: [group('t1', 'Thriller', 'Michael Jackson')] });
	const [out, got] = await Promise.all([
		w.search.search('thriller', 'album'),
		w.search.musicbrainzGet('artist/f27ec8db-af05-4f36-916e-3d57f91ecf5e', { inc: 'url-rels' })
	]);
	assert.ok(out.ok);
	assert.ok(got.ok);
	assert.deepEqual(w.mbCalls.map((c) => c.at), [0, 1000]);
	const lookup = w.mbCalls.find((c) => c.url.pathname.startsWith('/ws/2/artist/'));
	assert.equal(lookup?.url.pathname, '/ws/2/artist/f27ec8db-af05-4f36-916e-3d57f91ecf5e');
	assert.equal(lookup?.url.searchParams.get('inc'), 'url-rels');
	assert.equal(lookup?.url.searchParams.get('fmt'), 'json');
	assert.equal(lookup?.userAgent, USER_AGENT);
	assert.ok(w.mbCalls.some((c) => c.url.pathname === '/ws/2/release-group'));
});

test('musicbrainzGet answers 502 on failure and refuses paths outside the web service', async () => {
	const w = world({ mbStatus: 500 });
	assert.deepEqual(await w.search.musicbrainzGet('artist/x', {}), { ok: false, status: 502, message: MESSAGES.upstream });
	const calls = w.mbCalls.length;
	for (const path of ['//evil.example/x', '../../x', 'https://evil.example/ws/2/x']) {
		assert.deepEqual(await w.search.musicbrainzGet(path, {}), { ok: false, status: 502, message: MESSAGES.upstream }, path);
	}
	assert.equal(w.mbCalls.length, calls);
});

test('more=1 keeps the saved results when MusicBrainz fails', async () => {
	const saved = [album('a', 'Dangerous', 'Michael Jackson')];
	const w = world({ find: async () => saved, mbStatus: 500 });
	assert.deepEqual(await w.search.search('dangerous', 'album', { more: true }), {
		ok: true, status: 200, items: saved, source: 'database', warning: MESSAGES.upstream
	});
	const none = world({ find: async () => [], mbStatus: 500 });
	assert.deepEqual(await none.search.search('dangerous', 'album', { more: true }), {
		ok: false, status: 502, message: MESSAGES.upstream
	});
});

test('past the visitor limit MusicBrainz is not called: saved results stay, otherwise 429', async () => {
	const saved = [album('a', 'Dangerous', 'Michael Jackson')];
	const refuse = () => false;
	const some = world({ find: async () => saved });
	assert.deepEqual(await some.search.search('dangerous', 'album', { more: true, allow: refuse }), {
		ok: true, status: 200, items: saved, source: 'database', warning: LIMITED
	});
	const none = world({ find: async () => [] });
	assert.deepEqual(await none.search.search('dangerous', 'album', { allow: refuse }), { ok: false, status: 429, message: LIMITED });
	assert.equal(some.mbCalls.length + none.mbCalls.length, 0);
});

test('a search answered by our database does not use up the visitor limit', async () => {
	let asked = 0;
	const w = world({ find: async () => [album('a', 'Dangerous', 'Michael Jackson')] });
	await w.search.search('dangerous', 'album', { allow: () => (asked++, true) });
	assert.equal(asked, 0);
});
