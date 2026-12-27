// Which home a visitor gets (S16a). Run with `node --test src/lib/home.test.ts`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseHome, pickReviewOfTheDay, RECENT_REVIEW_MS } from '../../src/lib/home.ts';

const now = new Date('2026-12-27T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

test('five days are 432000000 ms', () => {
	assert.equal(RECENT_REVIEW_MS, 5 * DAY);
});

test('no review (signed out or never reviewed) gets search first', () => {
	assert.equal(chooseHome(null, now), 'search');
});

test('a review written just now gets the journal', () => {
	assert.equal(chooseHome(new Date(now.getTime()), now), 'journal');
});

test('a review exactly 5 days old still gets the journal', () => {
	assert.equal(chooseHome(new Date(now.getTime() - 5 * DAY), now), 'journal');
});

test('a review 5 days and 1 ms old gets search first', () => {
	assert.equal(chooseHome(new Date(now.getTime() - 5 * DAY - 1), now), 'search');
});

test('a review dated in the future counts as recent', () => {
	assert.equal(chooseHome(new Date(now.getTime() + DAY), now), 'journal');
});

test('an invalid date gets search first', () => {
	assert.equal(chooseHome(new Date('not a date'), now), 'search');
});

const r = (id: number, rating: number) => ({ id, rating });

test('review of the day: the first 5-star review that is not the newest', () => {
	assert.equal(pickReviewOfTheDay([r(1, 5), r(2, 4), r(3, 5), r(4, 5)])?.id, 3);
});

test('review of the day: none when only the newest has 5 stars, or no reviews', () => {
	assert.equal(pickReviewOfTheDay([r(1, 5), r(2, 4)]), null);
	assert.equal(pickReviewOfTheDay([]), null);
});
