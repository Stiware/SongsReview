// "Más reseñados" on /albums and /artists (S22b): how reviewed albums and artists are listed,
// and listen counts kept out of what the pages show (S22a). Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REVIEWED_LIMIT, reviewedAlbums, reviewedArtists } from '../../src/lib/browse.ts';
import { countText } from '../../src/lib/format.ts';

const MBID = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const work = (id: number, title = `Album ${id}`) => ({
	id,
	mbid: MBID(id),
	slug: title.toLowerCase().replace(/\s+/g, '-'),
	title,
	artist: 'Artist',
	cover_url: `https://x/${id}.jpg`
});
const rating = (workId: number, count: number, average: number | string | null) => ({
	work_id: workId,
	review_count: count,
	average_rating: average
});

test('reviewed albums: most reviews first, then the best average, linked to their own page', () => {
	const list = reviewedAlbums(
		[rating(1, 2, 3), rating(2, 5, '4.20'), rating(3, 2, 4.5)],
		[work(1), work(2, 'Thriller'), work(3)]
	);
	assert.deepEqual(
		list.map((a) => [a.title, a.reviewCount, a.average]),
		[['Thriller', 5, 4.2], ['Album 3', 2, 4.5], ['Album 1', 2, 3]]
	);
	assert.deepEqual(list[0], {
		mbid: MBID(2),
		title: 'Thriller',
		artist: 'Artist',
		coverUrl: 'https://x/2.jpg',
		href: `/albums/thriller-${MBID(2).slice(0, 8)}`,
		reviewCount: 5,
		average: 4.2
	});
});

test('reviewed albums: at most 12, and a rating without its works row is left out', () => {
	assert.equal(REVIEWED_LIMIT, 12);
	const ids = Array.from({ length: 15 }, (_, i) => i + 1);
	assert.equal(reviewedAlbums(ids.map((id) => rating(id, 1, 4)), ids.map((id) => work(id))).length, 12);
	assert.deepEqual(reviewedAlbums([rating(9, 3, 5)], []), []);
	assert.deepEqual(reviewedAlbums([], []), []);
});

test('reviewed artists keep their credited photo, else the cover of what was reviewed', () => {
	const list = reviewedArtists([
		{ slug: 'queen', name: 'Queen', cover_url: 'https://x/q.jpg', review_count: 4, average_rating: '4.75' },
		{ slug: 'beta', name: 'Béta', cover_url: null, review_count: 1, average_rating: 3 }
	]);
	assert.equal(list.length, 2);
	assert.match(list[0].imageUrl ?? '', /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/Queen_/);
	assert.deepEqual(
		{ ...list[1] },
		{ slug: 'beta', name: 'Béta', imageUrl: null, href: '/artists/beta', reviewCount: 1, average: 3 }
	);
	assert.deepEqual([list[0].reviewCount, list[0].average, list[0].href], [4, 4.75, '/artists/queen']);
});

test('reviewed artists without a page of their own are left out, and at most 12 are kept', () => {
	const row = (slug: string) => ({ slug, name: slug, cover_url: null, review_count: 1, average_rating: 5 });
	assert.deepEqual(reviewedArtists([row(''), row('various-artists'), row('a\u0000b')]), []);
	assert.equal(reviewedArtists(Array.from({ length: 20 }, (_, i) => row(`a${i}`))).length, 12);
});

test('the totals read "596 artistas guardados" and "1 álbum guardado"', () => {
	assert.equal(countText(596, 'savedArtist'), '596 artistas guardados');
	assert.equal(countText(1, 'savedArtist'), '1 artista guardado');
	assert.equal(countText(1, 'savedAlbum'), '1 álbum guardado');
	assert.equal(countText(1500, 'savedAlbum'), '1500 álbumes guardados');
});
