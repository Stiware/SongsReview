// MusicBrainz search rules (S12a-S12c), with a stubbed fetch, clock and sleep: no network.
// Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	BUDGET_MS,
	CACHE_TTL_MS,
	MESSAGES,
	MIN_INTERVAL_MS,
	USER_AGENT,
	buildQuery,
	createCatalog,
	escapeLucene
} from '../../src/lib/server/musicbrainz.ts';

type Call = { url: URL; init: RequestInit | undefined; at: number };
type Respond = (url: URL, init: RequestInit | undefined, n: number) => Promise<Response> | Response;

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', ...headers }
	});
}

/** A fake world: a clock that only moves when the code sleeps, and recorded calls. */
function world(mb: Respond, lb: Respond = () => json([]), extra: { budgetMs?: number; cacheMax?: number } = {}) {
	let t = 0;
	const mbCalls: Call[] = [];
	const lbCalls: Call[] = [];
	const sleeps: number[] = [];
	const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
		const url = new URL(String(input));
		if (url.hostname === 'musicbrainz.org') {
			mbCalls.push({ url, init, at: t });
			return mb(url, init, mbCalls.length);
		}
		if (url.hostname === 'api.listenbrainz.org') {
			lbCalls.push({ url, init, at: t });
			return lb(url, init, lbCalls.length);
		}
		throw new Error(`unexpected host ${url.hostname}`);
	}) as typeof globalThis.fetch;
	const catalog = createCatalog({
		fetch,
		now: () => t,
		sleep: async (ms: number) => {
			sleeps.push(ms);
			t += ms;
		},
		...extra
	});
	return {
		catalog,
		mbCalls,
		lbCalls,
		sleeps,
		get now() {
			return t;
		},
		advance(ms: number) {
			t += ms;
		}
	};
}

function credit(...names: string[]) {
	return names.map((name, i) => ({
		name,
		joinphrase: i < names.length - 1 ? ' & ' : '',
		artist: { id: `artist-${name}`, name }
	}));
}

function release(id: string, title: string, rg: string, primary: string, secondary: string[] = [], status = 'Official') {
	return {
		id,
		title,
		status,
		'release-group': { id: rg, 'primary-type': primary, 'secondary-types': secondary }
	};
}

function recording(id: string, title: string, artist: string, releases: unknown[] = []) {
	return { id, title, 'artist-credit': credit(artist), releases };
}

function releaseGroup(id: string, title: string, artist: string) {
	return { id, title, 'primary-type': 'Album', 'artist-credit': credit(artist) };
}

const recordings = (...r: unknown[]) => json({ count: r.length, recordings: r });
const groups = (...r: unknown[]) => json({ count: r.length, 'release-groups': r });

// S12a: validation

test('rejects an empty, blank or 101-character query with 400 and no upstream call', async () => {
	const w = world(() => recordings());
	for (const q of ['', '   ', 'x'.repeat(101), null, undefined, 42]) {
		const out = await w.catalog.search(q, 'song');
		assert.deepEqual(out, { ok: false, status: 400, message: MESSAGES.query }, String(q));
	}
	assert.equal(w.mbCalls.length, 0);
	assert.equal(w.lbCalls.length, 0);
});

test('accepts 1 and 100 characters, counted after trimming', async () => {
	const w = world(() => recordings());
	assert.equal((await w.catalog.search('a', 'song')).status, 200);
	assert.equal((await w.catalog.search(`  ${'b'.repeat(100)}  `, 'song')).status, 200);
	assert.equal(w.mbCalls.length, 2);
});

test('rejects a kind other than song or album with 400 and no upstream call', async () => {
	const w = world(() => recordings());
	for (const kind of ['artist', '', null, 'SONG']) {
		const out = await w.catalog.search('queen', kind);
		assert.deepEqual(out, { ok: false, status: 400, message: MESSAGES.kind }, String(kind));
	}
	assert.equal(w.mbCalls.length, 0);
});

// S12a: Lucene escaping and the query shape

test('escapes every Lucene special character', () => {
	assert.equal(escapeLucene('AC/DC'), 'AC\\/DC');
	assert.equal(
		escapeLucene('+-&|!(){}[]^"~*?:\\/'),
		'\\+\\-\\&\\|\\!\\(\\)\\{\\}\\[\\]\\^\\"\\~\\*\\?\\:\\\\\\/'
	);
});

test('every word must match the title or the artist; operators lose their meaning', () => {
	assert.equal(
		buildQuery('AC/DC  Back', 'song'),
		'(recording:(ac\\/dc) OR artist:(ac\\/dc)) AND (recording:(back) OR artist:(back)) AND NOT video:true'
	);
	assert.equal(
		buildQuery('Thriller', 'album'),
		'(releasegroup:(thriller) OR artist:(thriller)) AND primarytype:album'
	);
	assert.equal(
		buildQuery('rock AND roll', 'album'),
		'(releasegroup:(rock) OR artist:(rock)) AND (releasegroup:(and) OR artist:(and)) AND (releasegroup:(roll) OR artist:(roll)) AND primarytype:album'
	);
});

test('words without letters or digits are skipped, unless nothing else is left', () => {
	assert.equal(
		buildQuery('simon & garfunkel', 'song'),
		'(recording:(simon) OR artist:(simon)) AND (recording:(garfunkel) OR artist:(garfunkel)) AND NOT video:true'
	);
	assert.equal(buildQuery('!!!', 'album'), '(releasegroup:(\\!\\!\\!) OR artist:(\\!\\!\\!)) AND primarytype:album');
});

// S12b: request shape

test('song search calls /ws/2/recording with limit 100, JSON and the User-Agent', async () => {
	const w = world(() => recordings());
	await w.catalog.search('  Yesterday Beatles ', 'song');
	assert.equal(w.mbCalls.length, 1);
	const { url, init } = w.mbCalls[0];
	assert.equal(url.origin + url.pathname, 'https://musicbrainz.org/ws/2/recording');
	assert.equal(url.searchParams.get('query'), buildQuery('Yesterday Beatles', 'song'));
	assert.equal(url.searchParams.get('limit'), '100');
	assert.equal(url.searchParams.get('fmt'), 'json');
	assert.equal(new Headers(init?.headers).get('user-agent'), USER_AGENT);
	assert.equal(USER_AGENT, 'SongReview/0.1 (https://github.com/Stiware/SongsReview)');
});

test('album search calls /ws/2/release-group', async () => {
	const w = world(() => groups());
	await w.catalog.search('21 adele', 'album');
	const { url, init } = w.mbCalls[0];
	assert.equal(url.origin + url.pathname, 'https://musicbrainz.org/ws/2/release-group');
	assert.equal(url.searchParams.get('query'), buildQuery('21 adele', 'album'));
	assert.equal(url.searchParams.get('limit'), '100');
	assert.equal(new Headers(init?.headers).get('user-agent'), USER_AGENT);
});

// S12b: at most one request per second

test('requests are spaced at least one second apart, also when concurrent', async () => {
	const w = world(() => recordings());
	await Promise.all([
		w.catalog.search('one', 'song'),
		w.catalog.search('two', 'song'),
		w.catalog.search('three', 'album')
	]);
	await w.catalog.search('four', 'song');
	const at = w.mbCalls.map((c) => c.at);
	assert.equal(at.length, 4);
	for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= MIN_INTERVAL_MS, `gap ${i}: ${at}`);
});

test('no wait when the previous request is more than a second old', async () => {
	const w = world(() => recordings());
	await w.catalog.search('one', 'song');
	w.advance(5000);
	await w.catalog.search('two', 'song');
	assert.deepEqual(w.sleeps, []);
});

// S12b: 503, Retry-After and the 10 second limit

test('503 is retried after Retry-After seconds', async () => {
	const w = world((_u, _i, n) =>
		n === 1 ? json({ error: 'busy' }, 503, { 'retry-after': '3' }) : recordings(recording('r1', 'Yesterday', 'The Beatles'))
	);
	const out = await w.catalog.search('yesterday', 'song');
	assert.equal(out.status, 200);
	assert.equal(w.mbCalls.length, 2);
	assert.ok(w.mbCalls[1].at - w.mbCalls[0].at >= 3000);
	assert.ok(w.mbCalls[1].at - w.mbCalls[0].at < 3000 + MIN_INTERVAL_MS);
});

test('503 without Retry-After waits one second', async () => {
	const w = world((_u, _i, n) => (n === 1 ? json({}, 503) : recordings()));
	assert.equal((await w.catalog.search('yesterday', 'song')).status, 200);
	assert.equal(w.mbCalls[1].at - w.mbCalls[0].at, 1000);
});

test('keeps retrying 503 only within 10 seconds, then answers 503 busy', async () => {
	const w = world(() => json({}, 503, { 'retry-after': '4' }));
	const out = await w.catalog.search('yesterday', 'song');
	assert.deepEqual(out, { ok: false, status: 503, message: MESSAGES.busy });
	assert.equal(MESSAGES.busy, 'MusicBrainz está ocupado. Inténtalo de nuevo en unos segundos.');
	assert.deepEqual(w.mbCalls.map((c) => c.at), [0, 4000, 8000]);
	assert.ok(w.now <= BUDGET_MS);
});

test('a Retry-After beyond the limit answers 503 at once', async () => {
	const w = world(() => json({}, 503, { 'retry-after': '30' }));
	const out = await w.catalog.search('yesterday', 'song');
	assert.equal(out.status, 503);
	assert.equal(w.mbCalls.length, 1);
	assert.equal(w.now, 0);
});

test('a request that hangs past the limit answers 503 busy', async () => {
	const w = world(
		(_u, init) =>
			new Promise<Response>((_resolve, reject) => {
				init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
			}),
		undefined,
		{ budgetMs: 30 }
	);
	const out = await w.catalog.search('yesterday', 'song');
	assert.deepEqual(out, { ok: false, status: 503, message: MESSAGES.busy });
});

test('other failures answer 502', async () => {
	const cases: Respond[] = [
		() => json({ error: 'boom' }, 500),
		() => json({ error: 'bad' }, 400),
		() => new Response('not json', { status: 200 }),
		() => json({ unexpected: true }),
		() => Promise.reject(new TypeError('fetch failed'))
	];
	for (const [i, respond] of cases.entries()) {
		const w = world(respond);
		const out = await w.catalog.search('yesterday', 'song');
		assert.deepEqual(out, { ok: false, status: 502, message: MESSAGES.upstream }, `case ${i}`);
		assert.equal(w.mbCalls.length, 1, `case ${i}`);
	}
});

// S12b: cache

test('a repeated search within 10 minutes is served from memory', async () => {
	const w = world(() => recordings(recording('r1', 'Yesterday', 'The Beatles')));
	const first = await w.catalog.search('Yesterday Beatles', 'song');
	w.advance(CACHE_TTL_MS - 1);
	const second = await w.catalog.search('  yesterday   beatles ', 'song');
	assert.deepEqual(second, first);
	assert.equal(w.mbCalls.length, 1);
	assert.equal(w.lbCalls.length, 1);
	w.advance(2);
	await w.catalog.search('yesterday beatles', 'song');
	assert.equal(w.mbCalls.length, 2);
});

test('song and album results are cached apart', async () => {
	const w = world((u) => (u.pathname.endsWith('recording') ? recordings() : groups()));
	await w.catalog.search('thriller', 'song');
	await w.catalog.search('thriller', 'album');
	assert.equal(w.mbCalls.length, 2);
});

test('the cache is bounded and drops the oldest entry', async () => {
	const w = world(() => recordings(), undefined, { cacheMax: 2 });
	await w.catalog.search('a', 'song');
	await w.catalog.search('b', 'song');
	await w.catalog.search('c', 'song');
	assert.equal(w.mbCalls.length, 3);
	await w.catalog.search('c', 'song');
	await w.catalog.search('b', 'song');
	assert.equal(w.mbCalls.length, 3);
	await w.catalog.search('a', 'song');
	assert.equal(w.mbCalls.length, 4);
});

test('failures are not cached', async () => {
	const w = world((_u, _i, n) => (n === 1 ? json({}, 500) : recordings()));
	assert.equal((await w.catalog.search('a', 'song')).status, 502);
	assert.equal((await w.catalog.search('a', 'song')).status, 200);
	assert.equal(w.mbCalls.length, 2);
});

// S12c: ListenBrainz ranking and merging

test('songs are ordered by ListenBrainz listen counts', async () => {
	const w = world(
		() =>
			recordings(
				recording('a', 'Yesterday', 'Cover Band'),
				recording('b', 'Yesterday', 'The Beatles'),
				recording('c', 'Yesterday Once More', 'Carpenters')
			),
		() =>
			json([
				{ recording_mbid: 'a', total_listen_count: null },
				{ recording_mbid: 'b', total_listen_count: 900 },
				{ recording_mbid: 'c', total_listen_count: 50 }
			])
	);
	const out = await w.catalog.search('yesterday', 'song');
	assert.ok(out.ok);
	assert.deepEqual(out.items.map((i) => i.mbid), ['b', 'c', 'a']);
	const { url, init } = w.lbCalls[0];
	assert.equal(url.href, 'https://api.listenbrainz.org/1/popularity/recording');
	assert.equal(init?.method, 'POST');
	assert.deepEqual(JSON.parse(String(init?.body)), { recording_mbids: ['a', 'b', 'c'] });
	assert.equal(new Headers(init?.headers).get('user-agent'), USER_AGENT);
	assert.equal(new Headers(init?.headers).get('content-type'), 'application/json');
});

test('albums are ordered by release-group listen counts', async () => {
	const w = world(
		() => groups(releaseGroup('x', 'Thriller', 'Some Band'), releaseGroup('y', 'Thriller', 'Michael Jackson')),
		() =>
			json([
				{ release_group_mbid: 'x', total_listen_count: 3 },
				{ release_group_mbid: 'y', total_listen_count: 5000 }
			])
	);
	const out = await w.catalog.search('thriller', 'album');
	assert.ok(out.ok);
	assert.deepEqual(out.items, [
		{
			mbid: 'y',
			kind: 'album',
			title: 'Thriller',
			artist: 'Michael Jackson',
			album: null,
			coverUrl: 'https://coverartarchive.org/release-group/y/front-250'
		},
		{
			mbid: 'x',
			kind: 'album',
			title: 'Thriller',
			artist: 'Some Band',
			album: null,
			coverUrl: 'https://coverartarchive.org/release-group/x/front-250'
		}
	]);
	assert.equal(w.lbCalls[0].url.href, 'https://api.listenbrainz.org/1/popularity/release-group');
	assert.deepEqual(JSON.parse(String(w.lbCalls[0].init?.body)), { release_group_mbids: ['x', 'y'] });
});

test('duplicates with the same title and artist are merged into the most listened one', async () => {
	const w = world(
		() =>
			recordings(
				recording('live', 'Bohemian Rhapsody', 'Queen'),
				recording('studio', 'bohemian rhapsody', 'Queen'),
				recording('cover', 'Bohemian Rhapsody', 'Panic! at the Disco')
			),
		() =>
			json([
				{ recording_mbid: 'live', total_listen_count: 10 },
				{ recording_mbid: 'studio', total_listen_count: 99999 },
				{ recording_mbid: 'cover', total_listen_count: 20 }
			])
	);
	const out = await w.catalog.search('bohemian rhapsody', 'song');
	assert.ok(out.ok);
	assert.deepEqual(out.items.map((i) => [i.mbid, i.artist]), [
		['studio', 'Queen'],
		['cover', 'Panic! at the Disco']
	]);
});

test('if ListenBrainz fails, MusicBrainz order is kept (duplicates still merged)', async () => {
	const failures: Respond[] = [() => json({ error: 'x' }, 500), () => Promise.reject(new Error('down')), () => json({ bad: 1 })];
	for (const [i, lb] of failures.entries()) {
		const w = world(
			() =>
				recordings(
					recording('a', 'Song', 'One'),
					recording('b', 'Song', 'Two'),
					recording('c', 'song', 'One')
				),
			lb
		);
		const out = await w.catalog.search('song', 'song');
		assert.ok(out.ok, `case ${i}`);
		assert.deepEqual(out.items.map((x) => x.mbid), ['a', 'b'], `case ${i}`);
	}
});

test('ListenBrainz is not called when MusicBrainz finds nothing', async () => {
	const w = world(() => recordings());
	const out = await w.catalog.search('zzzz', 'song');
	assert.deepEqual(out, { ok: true, status: 200, items: [] });
	assert.equal(w.lbCalls.length, 0);
});

// Song normalization

test('a song takes its album and cover from an official studio album release', async () => {
	const w = world(() =>
		recordings(
			recording('r', 'Blinding Lights', 'The Weeknd', [
				release('1', 'Blinding Lights', 'rg-single', 'Single'),
				release('2', 'Hits 2020', 'rg-comp', 'Album', ['Compilation']),
				release('3', 'After Hours (bootleg)', 'rg-boot', 'Album', [], 'Bootleg'),
				release('4', 'After Hours', 'rg-album', 'Album')
			])
		)
	);
	const out = await w.catalog.search('blinding lights', 'song');
	assert.ok(out.ok);
	assert.deepEqual(out.items, [
		{
			mbid: 'r',
			kind: 'song',
			title: 'Blinding Lights',
			artist: 'The Weeknd',
			album: 'After Hours',
			coverUrl: 'https://coverartarchive.org/release-group/rg-album/front-250'
		}
	]);
});

test('without a studio album, an official release is used, and no release means no cover', async () => {
	const w = world(() =>
		recordings(
			recording('r1', 'Tune', 'Artist', [
				release('1', 'Bootleg', 'rg-b', 'Album', [], 'Bootleg'),
				release('2', 'Tune', 'rg-single', 'Single')
			]),
			recording('r2', 'Other', 'Artist')
		)
	);
	const out = await w.catalog.search('tune', 'song');
	assert.ok(out.ok);
	assert.equal(out.items[0].album, 'Tune');
	assert.equal(out.items[0].coverUrl, 'https://coverartarchive.org/release-group/rg-single/front-250');
	assert.equal(out.items[1].album, null);
	assert.equal(out.items[1].coverUrl, null);
});

test('album and cover come from the earliest official studio album by the same artist, across merged duplicates', async () => {
	const various = [{ name: 'Various Artists', joinphrase: '', artist: { id: '89ad4ac3-39f7-470e-963a-56509c546377', name: 'Various Artists' } }];
	const w = world(
		() =>
			recordings(
				recording('remaster', 'Bohemian Rhapsody', 'Queen', [
					{ ...release('1', '1979-12-04: In Concert, City Hall, Newcastle, UK', 'rg-boot', 'Album', ['Live'], 'Bootleg'), date: '1979-12-04' },
					{ ...release('2', 'Greatest Hits', 'rg-hits', 'Album', ['Compilation']), date: '1981-10-26' },
					{ ...release('3', 'Now 1975', 'rg-va', 'Album'), date: '1970', 'artist-credit': various },
					{ ...release('4', 'Rhapsody Covers', 'rg-other', 'Album'), date: '1960', 'artist-credit': credit('Someone Else') }
				]),
				recording('original', 'Bohemian Rhapsody', 'Queen', [
					{ ...release('5', 'A Night at the Opera (2011 remaster)', 'rg-anato-2011', 'Album'), date: '2011-03-14' },
					{ ...release('6', 'A Night at the Opera', 'rg-anato', 'Album'), date: '1975-11-21', 'artist-credit': credit('Queen') },
					{ ...release('7', 'Undated', 'rg-undated', 'Album') }
				])
			),
		() =>
			json([
				{ recording_mbid: 'remaster', total_listen_count: 9000 },
				{ recording_mbid: 'original', total_listen_count: 100 }
			])
	);
	const out = await w.catalog.search('bohemian rhapsody queen', 'song');
	assert.ok(out.ok);
	assert.deepEqual(out.items, [
		{
			mbid: 'remaster',
			kind: 'song',
			title: 'Bohemian Rhapsody',
			artist: 'Queen',
			album: 'A Night at the Opera',
			coverUrl: 'https://coverartarchive.org/release-group/rg-anato/front-250'
		}
	]);
});

test('an original soundtrack album counts as a studio album (Yesterday is on Help!)', async () => {
	const w = world(() =>
		recordings(
			recording('y', 'Yesterday', 'The Beatles', [
				{ ...release('1', 'Yesterday… and Today', 'rg-ydt', 'Album'), date: '1966-06-20' },
				{ ...release('2', 'Help!', 'rg-help', 'Album', ['Soundtrack']), date: '1965-08-06' },
				{ ...release('3', '1', 'rg-one', 'Album', ['Compilation']), date: '1960' },
				{ ...release('4', 'Live at the BBC', 'rg-bbc', 'Album', ['Live']), date: '1961' }
			])
		)
	);
	const out = await w.catalog.search('yesterday beatles', 'song');
	assert.ok(out.ok);
	assert.equal(out.items[0].album, 'Help!');
	assert.equal(out.items[0].coverUrl, 'https://coverartarchive.org/release-group/rg-help/front-250');
});

test('a song with only bootleg releases has no album and no cover', async () => {
	const w = world(() =>
		recordings(recording('r', 'Tune', 'Artist', [release('1', 'Live Somewhere', 'rg-b', 'Album', ['Live'], 'Bootleg')]))
	);
	const out = await w.catalog.search('tune', 'song');
	assert.ok(out.ok);
	assert.equal(out.items[0].album, null);
	assert.equal(out.items[0].coverUrl, null);
});

test('artist credits keep their join phrases', async () => {
	const w = world(() => json({ recordings: [{ id: 'r', title: 'Under Pressure', 'artist-credit': credit('Queen', 'David Bowie') }] }));
	const out = await w.catalog.search('under pressure', 'song');
	assert.ok(out.ok);
	assert.equal(out.items[0].artist, 'Queen & David Bowie');
});
