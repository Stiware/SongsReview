// The one home (S16b, S16c): how many reviews and popular albums it shows. Run with
// `pnpm run test:unit`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as home from '../../src/lib/home.ts';

const { HOME_LATEST, HOME_POPULAR, pickPopularAlbums, popularReadSize } = home;

test('the home shows the latest 4 reviews and 6 popular albums', () => {
	assert.equal(HOME_LATEST, 4);
	assert.equal(HOME_POPULAR, 6);
	assert.equal(popularReadSize(0), HOME_POPULAR);
	assert.equal(popularReadSize(40), HOME_POPULAR + 40, 'reviewed albums never leave the row short');
	assert.equal(popularReadSize(5000), 1000);
});

test('the review journal, the review of the day and the 5-day rule are gone', () => {
	for (const name of ['chooseHome', 'pickReviewOfTheDay', 'pickHomeReviews', 'RECENT_REVIEW_MS']) {
		assert.equal(name in home, false, name);
	}
});

const album = (mbid: string) => ({ mbid, title: mbid });

test('popular albums leave out the reviewed ones and keep the most listened first', () => {
	const albums = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map(album);
	assert.deepEqual(
		pickPopularAlbums(albums, new Set(['b', 'e'])).map((a) => a.mbid),
		['a', 'c', 'd', 'f', 'g', 'h']
	);
});

test('popular albums are at most 6, and fewer when that is all there is', () => {
	const albums = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(album);
	assert.equal(pickPopularAlbums(albums, new Set()).length, 6);
	assert.deepEqual(pickPopularAlbums(albums.slice(0, 3), new Set(['a'])).map((a) => a.mbid), ['b', 'c']);
	assert.deepEqual(pickPopularAlbums([], new Set()), []);
});
