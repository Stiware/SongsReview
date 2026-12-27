// Shared Spanish words and formats (S21a, S21b): dates, numbers, counts and labels the pages
// show. Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	countText,
	formatAverage,
	formatNumber,
	formatWhen,
	kindLabel,
	ratingText,
	reviewSummary
} from '../../src/lib/format.ts';

const NOW = new Date('2026-12-28T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

test('dates read "hace 5 min", "hace 3 h", "hace 2 días", then the day', () => {
	assert.equal(formatWhen(ago(20_000), NOW), 'ahora mismo');
	assert.equal(formatWhen(ago(MIN), NOW), 'hace 1 min');
	assert.equal(formatWhen(ago(5 * MIN), NOW), 'hace 5 min');
	assert.equal(formatWhen(ago(59 * MIN), NOW), 'hace 59 min');
	assert.equal(formatWhen(ago(HOUR), NOW), 'hace 1 h');
	assert.equal(formatWhen(ago(3 * HOUR), NOW), 'hace 3 h');
	assert.equal(formatWhen(ago(DAY), NOW), 'hace 1 día');
	assert.equal(formatWhen(ago(2 * DAY), NOW), 'hace 2 días');
	assert.equal(formatWhen(ago(6 * DAY), NOW), 'hace 6 días');
	assert.equal(formatWhen(new Date('2026-12-01T12:00:00Z'), NOW), '1 dic 2026');
	assert.equal(formatWhen(new Date('2025-12-28T12:00:00Z'), NOW), '28 dic 2025');
});

test('a date in the future reads "ahora mismo"', () => {
	assert.equal(formatWhen(new Date('2027-01-01T00:00:00Z'), NOW), 'ahora mismo');
});

test('numbers use Spanish separators', () => {
	assert.equal(formatNumber(7), '7');
	assert.equal(formatNumber(1234), '1234');
	assert.equal(formatNumber(12345), '12.345');
	assert.equal(formatNumber(1234567), '1.234.567');
});

test('an average has one decimal, with a comma', () => {
	assert.equal(formatAverage(4.25), '4,3');
	assert.equal(formatAverage(4), '4,0');
	assert.equal(formatAverage(3.67), '3,7');
});

test('counts use the singular only for one', () => {
	assert.equal(countText(1, 'review'), '1 reseña');
	assert.equal(countText(0, 'review'), '0 reseñas');
	assert.equal(countText(2, 'review'), '2 reseñas');
	assert.equal(countText(1, 'song'), '1 canción');
	assert.equal(countText(12, 'song'), '12 canciones');
	assert.equal(countText(1, 'album'), '1 álbum');
	assert.equal(countText(3, 'album'), '3 álbumes');
	assert.equal(countText(1, 'artist'), '1 artista');
	assert.equal(countText(1, 'listen'), '1 reproducción');
	assert.equal(countText(12345, 'listen'), '12.345 reproducciones');
	assert.equal(countText(1, 'savedAlbum'), '1 álbum guardado');
	assert.equal(countText(2, 'savedAlbum'), '2 álbumes guardados');
	assert.equal(countText(1, 'savedSong'), '1 canción guardada');
	assert.equal(countText(5, 'savedSong'), '5 canciones guardadas');
});

test('a rating reads "N de 5"', () => {
	assert.equal(ratingText(1), '1 de 5');
	assert.equal(ratingText(5), '5 de 5');
});

test('songs and albums are labeled "Canción" and "Álbum"', () => {
	assert.equal(kindLabel('song'), 'Canción');
	assert.equal(kindLabel('album'), 'Álbum');
});

test('the reviews of a search result: none yet, or the average and the count', () => {
	assert.equal(reviewSummary(0, null), 'Sin reseñas todavía');
	assert.equal(reviewSummary(1, 5), '★ 5,0 · 1 reseña');
	assert.equal(reviewSummary(6, 4.83), '★ 4,8 · 6 reseñas');
	assert.equal(reviewSummary(2, null), '2 reseñas');
});
