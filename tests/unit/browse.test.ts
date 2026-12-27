// Pure browsing rules (S17): addresses, paging, track lists from MusicBrainz and the
// track-list loader. Stubbed MusicBrainz and store, no network.
// Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	ALBUM_NOT_RETRIED_MS,
	PAGE_SIZE,
	albumPath,
	artistPath,
	artistPhoto,
	createTrackLoader,
	formatDuration,
	hasArtistPage,
	mainArtist,
	otherSongs,
	pageInfo,
	parseAlbumAddress,
	parsePage,
	parseSongId,
	pickRelease,
	slugify,
	songPath,
	tracksFromRelease,
	type MusicBrainzAnswer,
	type Track
} from '../../src/lib/browse.ts';

const THRILLER = 'f32fab67-77dd-3937-addc-9062e28e4c37';

test('slugify matches the database: accents dropped, any alphabet kept', () => {
	assert.equal(slugify('Beyoncé'), 'beyonce');
	assert.equal(slugify('AC/DC'), 'ac-dc');
	assert.equal(slugify('  Thriller (Deluxe)  '), 'thriller-deluxe');
	assert.equal(slugify('Сплин'), 'сплин');
	assert.equal(slugify('宇多田ヒカル'), '宇多田ヒカル');
	assert.equal(slugify('!!!'), '');
});

test('album addresses carry the first 8 characters of the mbid; empty slugs use the full mbid', () => {
	assert.equal(albumPath('thriller', THRILLER), '/albums/thriller-f32fab67');
	assert.equal(albumPath('', THRILLER), `/albums/${THRILLER}`);
	assert.equal(albumPath('сплин', THRILLER), '/albums/%D1%81%D0%BF%D0%BB%D0%B8%D0%BD-f32fab67');
	assert.equal(artistPath('michael-jackson'), '/artists/michael-jackson');
	assert.equal(artistPath('beyoncé'), '/artists/beyonc%C3%A9');
	assert.equal(songPath(THRILLER), `/songs/${THRILLER}`);
});

test('album addresses are read back: slug with mbid start, full mbid, or slug alone', () => {
	assert.deepEqual(parseAlbumAddress('thriller-f32fab67'), { slug: 'thriller', prefix: 'f32fab67', mbid: null });
	assert.deepEqual(parseAlbumAddress(THRILLER), { slug: '', prefix: null, mbid: THRILLER });
	assert.deepEqual(parseAlbumAddress(THRILLER.toUpperCase()), { slug: '', prefix: null, mbid: THRILLER });
	assert.deepEqual(parseAlbumAddress('thriller'), { slug: 'thriller', prefix: null, mbid: null });
	assert.deepEqual(parseAlbumAddress('21'), { slug: '21', prefix: null, mbid: null });
	assert.deepEqual(parseAlbumAddress('сплин-f32fab67'), { slug: 'сплин', prefix: 'f32fab67', mbid: null });
	assert.equal(parseAlbumAddress(''), null);
});

test('song ids: an mbid is a saved song; numbers (the removed sample songs) and anything else are unknown', () => {
	assert.equal(parseSongId('2'), null);
	assert.deepEqual(parseSongId(THRILLER), { mbid: THRILLER });
	assert.deepEqual(parseSongId(THRILLER.toUpperCase()), { mbid: THRILLER });
	assert.equal(parseSongId('0'), null);
	assert.equal(parseSongId('2.5'), null);
	assert.equal(parseSongId('thriller'), null);
});

test('pages: 48 per page, page 1 by default, bad or zero pages are unknown', () => {
	assert.equal(PAGE_SIZE, 48);
	assert.equal(parsePage(null), 1);
	assert.equal(parsePage('2'), 2);
	assert.equal(parsePage('0'), null);
	assert.equal(parsePage('-1'), null);
	assert.equal(parsePage('1.5'), null);
	assert.equal(parsePage('x'), null);
	assert.deepEqual(pageInfo(100, 1, '/albums'), {
		page: 1, pages: 3, total: 100, from: 0, to: 47, previous: null, next: '/albums?page=2'
	});
	assert.deepEqual(pageInfo(100, 3, '/albums'), {
		page: 3, pages: 3, total: 100, from: 96, to: 143, previous: '/albums?page=2', next: null
	});
	assert.equal(pageInfo(100, 2, '/albums').previous, '/albums');
	assert.equal(pageInfo(0, 1, '/albums').pages, 1);
});

test('artist photos: the eight credited Wikimedia photos, keyed by artist slug', () => {
	const mj = artistPhoto('michael-jackson');
	assert.ok(mj?.imageUrl.startsWith('https://commons.wikimedia.org/wiki/Special:FilePath/'));
	assert.ok(mj?.credit.startsWith('https://commons.wikimedia.org/wiki/File:'));
	for (const slug of ['the-weeknd', 'queen', 'led-zeppelin', 'eagles', 'eminem', 'nirvana', 'adele']) {
		assert.ok(artistPhoto(slug), slug);
	}
	assert.equal(artistPhoto('prince'), null);
});

test('durations only when known', () => {
	assert.equal(formatDuration(294_000), '4:54');
	assert.equal(formatDuration(61_500), '1:02');
	assert.equal(formatDuration(3_725_000), '1:02:05');
	assert.equal(formatDuration(null), null);
	assert.equal(formatDuration(0), null);
});

test('other songs: saved songs whose album is not saved for that artist', () => {
	const songs = [
		{ mbid: 'a', albumSlug: 'thriller' },
		{ mbid: 'b', albumSlug: 'bad' },
		{ mbid: 'c', albumSlug: null }
	];
	assert.deepEqual(
		otherSongs(songs, [{ slug: 'thriller' }]).map((s) => s.mbid),
		['b', 'c']
	);
});

const release = (id: string, status: string | null, date?: string) => ({ id, status, ...(date ? { date } : {}) });

test('the earliest official release wins, one with a date before one without', () => {
	assert.equal(
		pickRelease([
			release('late', 'Official', '1990-01-01'),
			release('boot', 'Bootleg', '1980-01-01'),
			release('nodate', 'Official'),
			release('year', 'Official', '1982'),
			release('first', 'Official', '1982-11-30')
		]),
		'first'
	);
	assert.equal(pickRelease([release('nodate', 'Official'), release('p', 'Promotion', '1982')]), 'nodate');
	assert.equal(pickRelease([release('boot', 'Bootleg', '1982')]), null);
	assert.equal(pickRelease([]), null);
});

const rec = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ id, title, length: 1000, ...extra });
const credit = (name: string, joinphrase = '') => ({ name, joinphrase, artist: { id: name } });

test('tracks keep disc and position, skip video and data tracks, and know their artist', () => {
	const body = {
		id: 'rel',
		'artist-credit': [credit('Michael Jackson')],
		media: [
			{
				position: 1,
				tracks: [
					{ position: 1, title: 'Wanna Be Startin’ Somethin’', length: 363000, recording: rec('r1', 'x') },
					{
						position: 2,
						title: 'Baby Be Mine',
						recording: rec('r2', 'Baby Be Mine', { length: 260000 }),
						'artist-credit': [credit('Michael Jackson', ' & '), credit('Paul McCartney')]
					},
					{ position: 3, title: 'Video', recording: rec('r3', 'Video', { video: true }) }
				],
				'data-tracks': [{ position: 4, title: 'Data', recording: rec('r4', 'Data') }]
			},
			{ position: 2, tracks: [{ position: 1, title: '', length: null, recording: { id: 'r5', title: 'Bonus' } }] }
		]
	};
	assert.deepEqual(tracksFromRelease(body), [
		{ disc: 1, position: 1, mbid: 'r1', title: 'Wanna Be Startin’ Somethin’', artist: 'Michael Jackson', lengthMs: 363000 },
		{ disc: 1, position: 2, mbid: 'r2', title: 'Baby Be Mine', artist: 'Michael Jackson & Paul McCartney', lengthMs: 260000 },
		{ disc: 2, position: 1, mbid: 'r5', title: 'Bonus', artist: 'Michael Jackson', lengthMs: null }
	]);
	assert.deepEqual(tracksFromRelease({}), []);
	assert.deepEqual(tracksFromRelease(null), []);
});

/** A stub MusicBrainz that answers the release browse, then the release lookup. */
function stubMusicBrainz(answers: Partial<Record<'release' | 'lookup', MusicBrainzAnswer>> = {}) {
	const calls: { path: string; params: Record<string, string> }[] = [];
	let release: (v: void) => void = () => {};
	const gate = new Promise<void>((r) => (release = r));
	const get = async (path: string, params: Record<string, string>): Promise<MusicBrainzAnswer> => {
		calls.push({ path, params });
		await gate;
		if (path === 'release') {
			return answers.release ?? { ok: true, body: { releases: [release_('rel1', 'Official', '1982-11-30')] } };
		}
		return (
			answers.lookup ?? {
				ok: true,
				body: {
					'artist-credit': [credit('Michael Jackson')],
					media: [{ position: 1, tracks: [{ position: 1, title: 'Thriller', length: 357000, recording: rec('t1', 'Thriller') }] }]
				}
			}
		);
	};
	return { get, calls, open: () => release() };
}
const release_ = release;

test('two visitors at once cause one lookup of two requests; the list is saved and remembered', async () => {
	const mb = stubMusicBrainz();
	const saved: { album: string; tracks: Track[] }[] = [];
	const loader = createTrackLoader({ get: mb.get, save: async (album, tracks) => void saved.push({ album, tracks }) });
	const a = loader.load(THRILLER);
	const b = loader.load(THRILLER);
	mb.open();
	const [ra, rb] = await Promise.all([a, b]);
	assert.equal(ra.status, 'ok');
	assert.deepEqual(rb, ra);
	assert.deepEqual(mb.calls, [
		{ path: 'release', params: { 'release-group': THRILLER, status: 'official', limit: '100' } },
		{ path: 'release/rel1', params: { inc: 'recordings artist-credits' } }
	]);
	assert.equal(saved.length, 1);
	assert.equal(saved[0].album, THRILLER);
	assert.deepEqual(saved[0].tracks.map((t) => t.title), ['Thriller']);
	// Asked again right after (before the database shows it): no new lookup.
	assert.deepEqual(await loader.load(THRILLER), ra);
	assert.equal(mb.calls.length, 2);
});

test('a failed save never breaks the answer', async () => {
	const mb = stubMusicBrainz();
	mb.open();
	const loader = createTrackLoader({ get: mb.get, save: async () => { throw new Error('db down'); } });
	const result = await loader.load(THRILLER);
	assert.equal(result.status, 'ok');
	assert.equal(result.status === 'ok' && result.tracks.length, 1);
});

test('an album with no usable release is not retried in the same process for a while', async () => {
	let now = 1_000_000;
	const mb = stubMusicBrainz({ release: { ok: true, body: { releases: [release('b', 'Bootleg', '1982')] } } });
	mb.open();
	const loader = createTrackLoader({ get: mb.get, save: async () => {}, now: () => now });
	assert.equal(loader.known(THRILLER), null);
	assert.deepEqual(await loader.load(THRILLER), { status: 'none' });
	assert.deepEqual(loader.known(THRILLER), { status: 'none' });
	assert.deepEqual(await loader.load(THRILLER), { status: 'none' });
	assert.equal(mb.calls.length, 1);
	now += ALBUM_NOT_RETRIED_MS + 1;
	assert.equal(loader.known(THRILLER), null);
	await loader.load(THRILLER);
	assert.equal(mb.calls.length, 2);
});

test('a release without usable tracks counts as no usable release', async () => {
	const mb = stubMusicBrainz({ lookup: { ok: true, body: { media: [{ position: 1, tracks: [] }] } } });
	mb.open();
	const loader = createTrackLoader({ get: mb.get, save: async () => assert.fail('nothing to save') });
	assert.deepEqual(await loader.load(THRILLER), { status: 'none' });
});

test('a busy or failing MusicBrainz is retried on the next view and nothing is saved', async () => {
	const mb = stubMusicBrainz({ release: { ok: false, status: 503, message: 'busy' } });
	mb.open();
	const loader = createTrackLoader({ get: mb.get, save: async () => assert.fail('nothing to save') });
	assert.deepEqual(await loader.load(THRILLER), { status: 'unavailable' });
	assert.deepEqual(await loader.load(THRILLER), { status: 'unavailable' });
	assert.equal(mb.calls.length, 2);

	const thrown = createTrackLoader({ get: async () => { throw new Error('boom'); }, save: async () => {} });
	assert.deepEqual(await thrown.load(THRILLER), { status: 'unavailable' });
});

test('addresses with control characters name nothing', () => {
	for (const bad of ['\u0000', 'a\u0000b', 'thriller\n', '\u007f']) {
		assert.equal(parseAlbumAddress(bad), null);
		assert.equal(hasArtistPage(bad), false);
	}
	assert.equal(hasArtistPage('米津玄師'), true);
});

test('a credit with guests belongs to its main artist, as in the database', () => {
	assert.equal(mainArtist('Drake feat. The Weeknd'), 'Drake');
	assert.equal(mainArtist('Uno (ft. Dos)'), 'Uno');
	assert.equal(mainArtist('Little Feat'), 'Little Feat');
});
