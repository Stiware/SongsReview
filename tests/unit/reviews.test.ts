// Writing and reading reviews (S20a-S20e): the form rules, the actions with stubbed reads and
// writes, and the lists the pages show. Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	MAX_REVIEW_LENGTH,
	REVIEW_MESSAGES,
	formatWhen,
	readReviewForm,
	readReviewId,
	textLength,
	type FeedRow
} from '../../src/lib/reviews.ts';
import {
	answerOf,
	createReviewActions,
	toRatingSummary,
	toReviewList,
	type ReviewWriter,
	type StoreAnswer
} from '../../src/lib/server/reviews.ts';
import { HOME_LATEST, excerpt, pickHomeReviews, toHomeReview } from '../../src/lib/home.ts';

const SONG = '0b9d7e1c-2c8f-4a6b-9d3e-1f2a3b4c5d6e';
const NOW = new Date('2026-12-28T12:00:00.000Z');

function form(fields: Record<string, string>) {
	const data = new FormData();
	for (const [k, v] of Object.entries(fields)) data.set(k, v);
	return data;
}

type Call = [string, ...unknown[]];

/** Stubbed reads and writes that record every call; each answers success unless overridden. */
function writer(overrides: Partial<ReviewWriter> = {}) {
	const calls: Call[] = [];
	const ok = async (): Promise<StoreAnswer> => ({ ok: true, rows: 1 });
	const stub: ReviewWriter = {
		saveWork: async () => 7,
		insert: ok,
		update: ok,
		remove: ok,
		...overrides
	};
	const recorded: ReviewWriter = {
		saveWork: (k, m) => (calls.push(['saveWork', k, m]), stub.saveWork(k, m)),
		insert: (t, r) => (calls.push(['insert', t, r]), stub.insert(t, r)),
		update: (t, u, w, c) => (calls.push(['update', t, u, w, c]), stub.update(t, u, w, c)),
		remove: (t, i) => (calls.push(['remove', t, i]), stub.remove(t, i))
	};
	return { calls, actions: createReviewActions(recorded) };
}

const signedIn = { user: { id: 'u1' }, token: 'jwt-1' };
const signedOut = { user: null, token: null };
const song = { kind: 'song' as const, mbid: SONG };

// ---------------------------------------------------------------- the form (S20a, S20b)

test('a rating is a whole number from 1 to 5 and the text has 1 to 2000 characters', () => {
	assert.equal(MAX_REVIEW_LENGTH, 2000);
	assert.deepEqual(readReviewForm(form({ rating: '4', body: 'Great' })), { ok: true, rating: 4, body: 'Great' });
	assert.deepEqual(readReviewForm(form({ rating: '1', body: 'x' })), { ok: true, rating: 1, body: 'x' });
	assert.deepEqual(readReviewForm(form({ rating: '5', body: 'x'.repeat(2000) })), {
		ok: true,
		rating: 5,
		body: 'x'.repeat(2000)
	});
	for (const rating of ['', '0', '6', '4.5', ' 4', '04', 'four', '1e0']) {
		const result = readReviewForm(form({ rating, body: 'Fine' }));
		assert.equal(result.ok, false, rating);
		if (!result.ok) {
			assert.equal(result.errors.rating, REVIEW_MESSAGES.rating, rating);
			assert.equal(result.errors.body, undefined);
			assert.deepEqual(result.values, { rating, body: 'Fine' });
		}
	}
	const missing = readReviewForm(form({ body: 'Fine' }));
	assert.equal(missing.ok, false);
	if (!missing.ok) assert.equal(missing.errors.rating, REVIEW_MESSAGES.rating);
});

test('text that shows nothing is refused, and what was typed is kept', () => {
	for (const body of ['', '   ', '\n\t', '\u00a0\u200b\u3000', '\ufe0f', '\u2800']) {
		const result = readReviewForm(form({ rating: '3', body }));
		assert.equal(result.ok, false, JSON.stringify(body));
		if (!result.ok) {
			assert.equal(result.errors.body, REVIEW_MESSAGES.empty);
			assert.equal(result.values.rating, '3');
		}
	}
});

test('length is counted in characters (code points) as the database does, with line breaks as one', () => {
	assert.equal(textLength('🎸'), 1);
	assert.equal(textLength('añ'), 2);
	assert.deepEqual(readReviewForm(form({ rating: '5', body: '🎸'.repeat(2000) })), {
		ok: true,
		rating: 5,
		body: '🎸'.repeat(2000)
	});
	const long = readReviewForm(form({ rating: '5', body: '🎸'.repeat(2001) }));
	assert.equal(long.ok, false);
	if (!long.ok) {
		assert.equal(long.errors.body, REVIEW_MESSAGES.tooLong(2001));
		assert.equal(long.values.body, '🎸'.repeat(2001));
	}
	// Browsers send line breaks as CR LF: each is kept as one line break.
	const lines = readReviewForm(form({ rating: '2', body: `${'x'.repeat(999)}\r\n${'y'.repeat(1000)}` }));
	assert.deepEqual(lines, { ok: true, rating: 2, body: `${'x'.repeat(999)}\n${'y'.repeat(1000)}` });
});

test('the ends of the text are trimmed; inner line breaks stay', () => {
	assert.deepEqual(readReviewForm(form({ rating: '3', body: '  First line\r\n\r\nSecond  \n' })), {
		ok: true,
		rating: 3,
		body: 'First line\n\nSecond'
	});
});

test('the messages say what to do', () => {
	assert.equal(REVIEW_MESSAGES.rating, 'Choose a rating from 1 to 5 stars.');
	assert.equal(REVIEW_MESSAGES.empty, 'Write a few words about it.');
	assert.equal(REVIEW_MESSAGES.tooLong(2001), 'Reviews can have up to 2000 characters; this one has 2001.');
	assert.equal(REVIEW_MESSAGES.signedOut, 'Sign in to write a review.');
});

test('a review id is a positive whole number', () => {
	assert.equal(readReviewId('12'), 12);
	for (const bad of [null, '', '0', '-1', '1.5', 'x', '99999999999999999999']) assert.equal(readReviewId(bad), null, String(bad));
});

// ---------------------------------------------------------------- writing (S20a-S20c)

test('signed out, nothing is called and the text is kept', async () => {
	const { calls, actions } = writer();
	const outcome = await actions.write(signedOut, song, form({ rating: '4', body: 'Kept' }));
	assert.deepEqual(outcome, {
		ok: false,
		status: 401,
		message: REVIEW_MESSAGES.signedOut,
		values: { rating: '4', body: 'Kept' }
	});
	assert.deepEqual(calls, []);
	assert.deepEqual(await actions.remove(signedOut, form({ review: '3' })), {
		ok: false,
		status: 401,
		message: REVIEW_MESSAGES.deleteSignedOut
	});
	assert.deepEqual(calls, []);
});

test('invalid values answer 400 without saving the work or the review', async () => {
	const { calls, actions } = writer();
	const outcome = await actions.write(signedIn, song, form({ rating: '9', body: ' ' }));
	assert.deepEqual(outcome, {
		ok: false,
		status: 400,
		message: REVIEW_MESSAGES.invalid,
		errors: { rating: REVIEW_MESSAGES.rating, body: REVIEW_MESSAGES.empty },
		values: { rating: '9', body: ' ' }
	});
	assert.deepEqual(calls, []);
});

test('a new review saves the work, then inserts with the user token', async () => {
	const { calls, actions } = writer();
	assert.deepEqual(await actions.write(signedIn, song, form({ rating: '5', body: 'Wow\r\nYes' })), { ok: true });
	assert.deepEqual(calls, [
		['saveWork', 'song', SONG],
		['insert', 'jwt-1', { work_id: 7, rating: 5, body: 'Wow\nYes' }]
	]);
});

test('an id we have not saved is refused before any review is written', async () => {
	const { calls, actions } = writer({ saveWork: async () => null });
	assert.deepEqual(await actions.write(signedIn, song, form({ rating: '5', body: 'x' })), {
		ok: false,
		status: 404,
		message: REVIEW_MESSAGES.unknownWork,
		values: { rating: '5', body: 'x' }
	});
	assert.deepEqual(calls, [['saveWork', 'song', SONG]]);
});

test('an existing review is updated: insert first, then update on conflict', async () => {
	const { calls, actions } = writer({ insert: async () => ({ ok: false, reason: 'conflict' }) });
	assert.deepEqual(await actions.write(signedIn, song, form({ rating: '2', body: 'Changed', edit: '1' })), { ok: true });
	assert.deepEqual(calls.slice(1), [
		['insert', 'jwt-1', { work_id: 7, rating: 2, body: 'Changed' }],
		['update', 'jwt-1', 'u1', 7, { rating: 2, body: 'Changed' }]
	]);
});

test('an update that changes no row is "not allowed or gone", never a success', async () => {
	const { actions } = writer({
		insert: async () => ({ ok: false, reason: 'conflict' }),
		update: async () => ({ ok: true, rows: 0 })
	});
	assert.deepEqual(await actions.write(signedIn, song, form({ rating: '2', body: 'Changed', edit: '1' })), {
		ok: false,
		status: 409,
		message: REVIEW_MESSAGES.notSaved,
		values: { rating: '2', body: 'Changed' }
	});
});

test('an expired session or a failing backend gives a clear message and keeps the text', async () => {
	const cases: [Partial<ReviewWriter>, number, string][] = [
		[{ insert: async () => ({ ok: false, reason: 'expired' }) }, 401, REVIEW_MESSAGES.expired],
		[{ insert: async () => ({ ok: false, reason: 'unavailable' }) }, 503, REVIEW_MESSAGES.unavailable],
		[{ insert: async () => ({ ok: false, reason: 'refused' }) }, 400, REVIEW_MESSAGES.refused],
		[{ insert: async () => { throw new Error('socket hang up'); } }, 503, REVIEW_MESSAGES.unavailable],
		[{ saveWork: async () => { throw new Error('timeout'); } }, 503, REVIEW_MESSAGES.unavailable],
		[
			{ insert: async () => ({ ok: false, reason: 'conflict' }), update: async () => ({ ok: false, reason: 'expired' }) },
			401,
			REVIEW_MESSAGES.expired
		]
	];
	for (const [override, status, message] of cases) {
		const { actions } = writer(override);
		assert.deepEqual(await actions.write(signedIn, song, form({ rating: '3', body: 'Line 1\nLine 2', edit: '1' })), {
			ok: false,
			status,
			message,
			values: { rating: '3', body: 'Line 1\nLine 2' }
		});
	}
});

test('a new review never replaces an existing one without saying so', async () => {
	const { calls, actions } = writer({ insert: async () => ({ ok: false, reason: 'conflict' }) });
	assert.deepEqual(await actions.write(signedIn, song, form({ rating: '1', body: 'Second thoughts' })), {
		ok: false,
		status: 409,
		message: REVIEW_MESSAGES.exists,
		values: { rating: '1', body: 'Second thoughts' }
	});
	assert.equal(calls.some(([name]) => name === 'update'), false);
});

test('a repeated rating or text is refused', () => {
	const twice = (name: string, a: string, b: string) => {
		const f = form({ rating: '4', body: 'x' });
		f.set(name, a);
		f.append(name, b);
		return readReviewForm(f);
	};
	assert.equal(twice('rating', '2', '5').ok, false);
	assert.equal(twice('body', 'a', 'b').ok, false);
});

// ---------------------------------------------------------------- deleting (S20a)

test('delete uses the user token; row level security decides', async () => {
	const { calls, actions } = writer();
	assert.deepEqual(await actions.remove(signedIn, form({ review: '42' })), { ok: true });
	assert.deepEqual(calls, [['remove', 'jwt-1', 42]]);
});

test('a delete that removes nothing is "not allowed or gone"', async () => {
	const { actions } = writer({ remove: async () => ({ ok: true, rows: 0 }) });
	assert.deepEqual(await actions.remove(signedIn, form({ review: '42' })), {
		ok: false,
		status: 404,
		message: REVIEW_MESSAGES.notAllowed
	});
});

test('a bad review id, an expired session or a failing backend', async () => {
	const bad = writer();
	assert.deepEqual(await bad.actions.remove(signedIn, form({ review: 'abc' })), {
		ok: false,
		status: 400,
		message: REVIEW_MESSAGES.notAllowed
	});
	assert.deepEqual(bad.calls, []);
	const expired = writer({ remove: async () => ({ ok: false, reason: 'expired' }) });
	assert.deepEqual(await expired.actions.remove(signedIn, form({ review: '1' })), {
		ok: false,
		status: 401,
		message: REVIEW_MESSAGES.deleteExpired
	});
	assert.equal((await expired.actions.remove(signedOut, form({ review: '1' })) as { message: string }).message, REVIEW_MESSAGES.deleteSignedOut);
	const down = writer({ remove: async () => { throw new Error('down'); } });
	assert.deepEqual(await down.actions.remove(signedIn, form({ review: '1' })), {
		ok: false,
		status: 503,
		message: REVIEW_MESSAGES.deleteUnavailable
	});
});

// ---------------------------------------------------------------- Data API answers

test('Data API answers become outcomes; an empty answer is zero rows', () => {
	assert.deepEqual(answerOf({ status: 201, data: [{ id: 1 }], error: null }), { ok: true, rows: 1 });
	assert.deepEqual(answerOf({ status: 200, data: [], error: null }), { ok: true, rows: 0 });
	assert.deepEqual(answerOf({ status: 200, data: null, error: null }), { ok: true, rows: 0 });
	assert.deepEqual(answerOf({ status: 401, data: null, error: { code: 'PGRST301' } }), { ok: false, reason: 'expired' });
	assert.deepEqual(answerOf({ status: 409, data: null, error: { code: 'WRITE_CONFLICT' } }), { ok: false, reason: 'conflict' });
	assert.deepEqual(answerOf({ status: 400, data: null, error: { code: '23514' } }), { ok: false, reason: 'refused' });
	assert.deepEqual(answerOf({ status: 403, data: null, error: { code: '42501' } }), { ok: false, reason: 'refused' });
	assert.deepEqual(answerOf({ status: 503, data: null, error: { code: 'DB_UNAVAILABLE' } }), { ok: false, reason: 'unavailable' });
	assert.deepEqual(answerOf({ status: 0, data: null, error: { message: 'fetch failed' } }), { ok: false, reason: 'unavailable' });
});

// ---------------------------------------------------------------- reading (S20a, S20d)

function row(id: number, userId: string, createdAt: string, extra: Partial<FeedRow> = {}): FeedRow {
	return {
		id,
		user_id: userId,
		rating: 4,
		body: `Review ${id}`,
		created_at: createdAt,
		updated_at: createdAt,
		work_id: 7,
		kind: 'song',
		mbid: SONG,
		title: 'Song',
		artist: 'Artist',
		slug: 'song',
		cover_url: null,
		album: null,
		author: `Author ${id}`,
		...extra
	};
}

test('the list is newest first, with the reader\'s own review first and the right buttons', () => {
	const rows = [
		row(1, 'a', '2026-12-20T12:00:00Z'),
		row(3, 'u1', '2026-12-25T12:00:00Z', { updated_at: '2026-12-27T12:00:00Z' }),
		row(2, 'b', '2026-12-28T11:00:00Z')
	];
	const mine = toReviewList(rows, { userId: 'u1', isAdmin: false }, NOW);
	assert.deepEqual(
		mine.map((r) => [r.id, r.mine, r.canDelete, r.edited]),
		[
			[3, true, true, true],
			[2, false, false, false],
			[1, false, false, false]
		]
	);
	assert.deepEqual(mine[1], {
		id: 2,
		author: 'Author 2',
		initial: 'A',
		rating: 4,
		body: 'Review 2',
		when: '1h ago',
		iso: '2026-12-28T11:00:00.000Z',
		edited: false,
		mine: false,
		canDelete: false
	});
	const admin = toReviewList(rows, { userId: 'x', isAdmin: true }, NOW);
	assert.deepEqual(admin.map((r) => [r.id, r.mine, r.canDelete]), [[2, false, true], [3, false, true], [1, false, true]]);
	assert.deepEqual(toReviewList(rows, null, NOW).map((r) => r.canDelete), [false, false, false]);
});

test('dates are written once, on the server', () => {
	assert.equal(formatWhen(new Date('2026-12-28T11:59:40Z'), NOW), 'just now');
	assert.equal(formatWhen(new Date('2026-12-28T11:55:00Z'), NOW), '5m ago');
	assert.equal(formatWhen(new Date('2026-12-28T09:00:00Z'), NOW), '3h ago');
	assert.equal(formatWhen(new Date('2026-12-26T12:00:00Z'), NOW), '2d ago');
	assert.equal(formatWhen(new Date('2026-12-01T12:00:00Z'), NOW), 'Dec 1, 2026');
	assert.equal(formatWhen(new Date('2027-01-01T00:00:00Z'), NOW), 'just now');
});

test('the average and count come from the ratings view; no reviews is none', () => {
	assert.deepEqual(toRatingSummary({ review_count: 2, average_rating: 4.5 }), { count: 2, average: 4.5 });
	assert.deepEqual(toRatingSummary({ review_count: 3, average_rating: '3.67' }), { count: 3, average: 3.67 });
	assert.deepEqual(toRatingSummary(null), { count: 0, average: null });
});

// ---------------------------------------------------------------- the homes (S20e)

test('a home review links to its song or album page', () => {
	const songReview = toHomeReview(row(5, 'a', '2026-12-28T10:00:00Z', { album: 'Album', cover_url: 'https://x/c.jpg' }), NOW);
	assert.deepEqual(songReview, {
		id: 5,
		rating: 4,
		author: 'Author 5',
		text: 'Review 5',
		when: '2h ago',
		work: {
			kind: 'song',
			title: 'Song',
			artist: 'Artist',
			album: 'Album',
			coverUrl: 'https://x/c.jpg',
			href: `/songs/${SONG}`
		}
	});
	const albumReview = toHomeReview(row(6, 'a', '2026-12-28T10:00:00Z', { kind: 'album', slug: 'thriller', album: null }), NOW);
	assert.equal(albumReview.work.href, `/albums/thriller-${SONG.slice(0, 8)}`);
	assert.equal(albumReview.work.album, null);
});

test('a home review shows the start of its text, cut at a word, on one line', () => {
	assert.equal(excerpt('Short and sweet'), 'Short and sweet');
	assert.equal(excerpt('Line one\n\nLine two'), 'Line one Line two');
	const long = `${'word '.repeat(60)}end`;
	const cut = excerpt(long);
	assert.ok(cut.endsWith('…'), cut);
	assert.ok(Array.from(cut).length <= 181, String(Array.from(cut).length));
	assert.ok(!cut.includes('wor…'), cut);
	assert.equal(excerpt('🎸'.repeat(300)), `${'🎸'.repeat(180)}…`);
	assert.equal(toHomeReview(row(9, 'a', '2026-12-28T10:00:00Z', { body: long }), NOW).text, cut);
});

const h = (id: number, rating: number) => ({ id, rating });

test('both homes show the latest 4 by anyone; the review of the day is not repeated among them', () => {
	assert.equal(HOME_LATEST, 4);
	// Latest 5 newest first, and the latest two 5-star reviews: enough for both rules.
	const latest = [h(10, 3), h(9, 4), h(8, 5), h(7, 2), h(6, 1)];
	const journal = pickHomeReviews(latest, [h(8, 5), h(3, 5)]);
	assert.equal(journal.reviewOfTheDay?.id, 8);
	assert.deepEqual(journal.latest.map((r) => r.id), [10, 9, 7, 6]);
	// The newest is a 5-star review: the next 5-star one is the review of the day.
	const newestFive = pickHomeReviews([h(10, 5), h(9, 4), h(8, 4), h(7, 4), h(6, 4)], [h(10, 5), h(2, 5)]);
	assert.equal(newestFive.reviewOfTheDay?.id, 2);
	assert.deepEqual(newestFive.latest.map((r) => r.id), [10, 9, 8, 7]);
	// No review of the day: just the latest 4.
	const none = pickHomeReviews([h(5, 5), h(4, 4), h(3, 4), h(2, 4), h(1, 4)], [h(5, 5)]);
	assert.equal(none.reviewOfTheDay, null);
	assert.deepEqual(none.latest.map((r) => r.id), [5, 4, 3, 2]);
});

test('with fewer than 4 reviews the homes show what there is; with none, nothing', () => {
	assert.deepEqual(pickHomeReviews([h(2, 4), h(1, 5)], [h(1, 5)]), { reviewOfTheDay: h(1, 5), latest: [h(2, 4)] });
	assert.deepEqual(pickHomeReviews([h(1, 3)], []), { reviewOfTheDay: null, latest: [h(1, 3)] });
	assert.deepEqual(pickHomeReviews([], []), { reviewOfTheDay: null, latest: [] });
});
