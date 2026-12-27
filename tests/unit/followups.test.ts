// Review follow-ups (S19a-S19d): pure rules of the home search box, covers, album pages and
// song pages. Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alsoSaved, pickSongAlbum } from '../../src/lib/browse.ts';
import { showImage } from '../../src/lib/components/cover.ts';
import { enterTarget } from '../../src/lib/components/home/homeSearch.ts';

// S19a: Enter opens a highlighted result only when it belongs to the text in the box.

const items = ['thriller', 'bad'];

test('Enter opens the highlighted result of the text in the box', () => {
	assert.equal(enterTarget({ items, active: 1, answered: 'mj', query: 'mj', shown: true }), 'bad');
	assert.equal(enterTarget({ items, active: 1, answered: 'mj', query: '  mj ', shown: true }), 'bad');
});

test('a result highlighted for the previous text is never opened by Enter', () => {
	assert.equal(enterTarget({ items, active: 0, answered: 'mj', query: 'mja', shown: true }), null);
	assert.equal(enterTarget({ items, active: 0, answered: 'mja', query: 'mj', shown: true }), null);
});

test('without a highlighted result or a shown list, Enter submits the search', () => {
	assert.equal(enterTarget({ items, active: -1, answered: 'mj', query: 'mj', shown: true }), null);
	assert.equal(enterTarget({ items, active: 5, answered: 'mj', query: 'mj', shown: true }), null);
	assert.equal(enterTarget({ items, active: 0, answered: 'mj', query: 'mj', shown: false }), null);
	assert.equal(enterTarget({ items: [], active: 0, answered: 'mj', query: 'mj', shown: true }), null);
});

// S19b: a new cover is shown after a previous one failed.

test('a cover shows its image unless that same image failed', () => {
	assert.equal(showImage('a.jpg', null), true);
	assert.equal(showImage('a.jpg', 'a.jpg'), false);
	assert.equal(showImage('b.jpg', 'a.jpg'), true);
	assert.equal(showImage(null, null), false);
	assert.equal(showImage('', null), false);
});

// S19c: an album also lists the saved songs that are not in its track list.

const song = (mbid: string, title: string) => ({ mbid, title });
const track = (mbid: string, title: string) => ({ mbid, title, disc: 1, position: 1, artist: 'A', lengthMs: null });

test('saved songs missing from the track list are "also saved", in their order', () => {
	const songs = [song('s1', 'Thriller'), song('s2', 'Thriller (Demo)'), song('s3', 'Beat It'), song('s4', 'Carousel')];
	const tracks = [track('s1', 'Thriller'), track('t2', 'Beat It')];
	assert.deepEqual(
		alsoSaved(songs, tracks).map((s) => s.mbid),
		['s2', 's4']
	);
});

test('a saved song matches a track by recording or by the same title, ignoring case and accents', () => {
	const songs = [song('x1', 'BEAT IT'), song('x2', 'Café  Society'), song('x3', 'Other')];
	const tracks = [track('t1', 'Beat It'), track('t2', 'Cafe Society')];
	assert.deepEqual(
		alsoSaved(songs, tracks).map((s) => s.mbid),
		['x3']
	);
	assert.deepEqual(alsoSaved([], tracks), []);
	assert.deepEqual(
		alsoSaved(songs, []).map((s) => s.mbid),
		['x1', 'x2', 'x3']
	);
});

// S19d: a song found in several albums always shows the same one, preferring a visible album.

const on = (albumMbid: string, lengthMs = 1000) => ({ albumMbid, lengthMs });
const album = (mbid: string, listenCount: number) => ({ mbid, listenCount });

test('the most listened visible album wins, whatever order the rows come in', () => {
	const tracks = [on('c'), on('a'), on('b')];
	const albums = [album('b', 10), album('c', 500)];
	const first = pickSongAlbum(tracks, albums);
	assert.equal(first?.album?.mbid, 'c');
	assert.equal(first?.track.albumMbid, 'c');
	const again = pickSongAlbum([...tracks].reverse(), [...albums].reverse());
	assert.deepEqual(again, first);
});

test('equal listens fall back to the album id, so the choice never changes', () => {
	const albums = [album('z', 5), album('m', 5)];
	assert.equal(pickSongAlbum([on('z'), on('m')], albums)?.album?.mbid, 'm');
	assert.equal(pickSongAlbum([on('m'), on('z')], [...albums].reverse())?.album?.mbid, 'm');
});

test('without a visible album, the same track is chosen and no album is shown', () => {
	const result = pickSongAlbum([on('q', 2), on('d', 1)], []);
	assert.deepEqual(result, { track: on('d', 1), album: null });
	assert.deepEqual(pickSongAlbum([on('d', 1), on('q', 2)], [album('x', 9)]), { track: on('d', 1), album: null });
	assert.equal(pickSongAlbum([], [album('x', 9)]), null);
});
