// Reviews wired to the backend (S20). Server side only. The rules live in
// `$lib/server/reviews` (pure); here are the Data API calls.
// Reads use the publishable key; the works row is saved with the service_role writer; the review
// is written, edited and deleted with the signed-in user's own token, read on the server for
// this request (`locals.accessToken`), so row level security decides.

import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { backendClients } from '$lib/server/catalog';
import {
	answerOf,
	createReviewActions,
	toRatingSummary,
	toReviewList,
	type ReviewValues,
	type ReviewView,
	type ReviewWriter,
	type WorkKind
} from '$lib/server/reviews';
import { FEED_COLUMNS, REVIEW_MESSAGES, type FeedRow } from '$lib/reviews';
import {
	HOME_FEED_LIMIT,
	HOME_FIVE_STAR_LIMIT,
	HOME_LATEST,
	pickHomeReviews,
	toHomeReview,
	type HomeReview,
	type HomeView
} from '$lib/home';

const TIMEOUT_MS = 5000;
/** Most reviews a song or album page lists; the count and average cover all of them. */
const PAGE_REVIEWS = 200;

/** The admin check only adds "Delete" links, so it may not hold the page. */
const ADMIN_TIMEOUT_MS = 1500;

const limit = (ms = TIMEOUT_MS) => AbortSignal.timeout(ms);

/** One line in the server log; never the text, the token or who wrote it. */
function logFailure(what: string, cause: unknown) {
	const { status, code, message } = (cause ?? {}) as { status?: number; code?: string; message?: string };
	console.error(`reviews: ${what} failed`, { status, code, message: String(message ?? cause).slice(0, 200) });
}

/** A write's answer, logged when the backend, not the visitor, is at fault. */
function checked(what: string, answer: { status: number; data: unknown; error: unknown }) {
	const result = answerOf(answer);
	if (!result.ok && result.reason === 'unavailable') logFailure(what, { ...(answer.error as object), status: answer.status });
	return result;
}

/** A client that sends this user's token: their own role and rows. */
function userClient(token: string) {
	const url = env.AMPLIFY_BACKEND_URL;
	const key = env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
	if (!url || !key) throw new Error('backend not configured');
	return createClient(url, key, { webTokenProvider: () => token });
}

function clients() {
	const db = backendClients();
	if (!db) throw new Error('backend not configured');
	return db;
}

const writer: ReviewWriter = {
	async saveWork(kind, mbid) {
		const { data, error } = await clients().writer.rpc('save_work', { work_kind: kind, work_mbid: mbid }).abortSignal(limit());
		if (error) {
			logFailure('saving the work', error);
			throw new Error(error.message);
		}
		return data === null || data === undefined ? null : Number(data);
	},
	async insert(token, row) {
		return checked('writing', await userClient(token).from('reviews').insert(row).select('id').abortSignal(limit()));
	},
	async update(token, userId, workId, change) {
		return checked(
			'editing',
			await userClient(token)
				.from('reviews')
				.update(change)
				.eq('work_id', workId)
				.eq('user_id', userId)
				.select('id')
				.abortSignal(limit())
		);
	},
	async remove(token, reviewId) {
		return checked('deleting', await userClient(token).from('reviews').delete().eq('id', reviewId).select('id').abortSignal(limit()));
	}
};

const actions = createReviewActions(writer);

/** What a failed review action sends back to the page. */
export interface ReviewFormResult {
	action: 'write' | 'delete';
	message: string;
	errors?: { rating?: string; body?: string };
	values?: ReviewValues;
	/** The review a failed delete was about. */
	review?: string;
}

async function formOf(event: RequestEvent): Promise<FormData | null> {
	try {
		return await event.request.formData();
	} catch {
		return null;
	}
}

const sessionOf = (event: RequestEvent) => ({ user: event.locals.user, token: event.locals.accessToken });

/** The page again, at its reviews; the new review shows at once. */
const back = (event: RequestEvent) => redirect(303, `${event.url.pathname}#reviews`);

const field = (form: FormData, name: string) => {
	const value = form.get(name);
	return typeof value === 'string' ? value : '';
};

/**
 * The `write` form action of a song or album page. `findMbid` names the work from the page's
 * address (the visitor sends nothing else about it); `null` when the address names none.
 */
export async function writeReview(event: RequestEvent, kind: WorkKind, findMbid: () => Promise<string | null>) {
	const form = await formOf(event);
	if (!form) return fail(400, { action: 'write', message: REVIEW_MESSAGES.invalid } satisfies ReviewFormResult);
	const values = { rating: field(form, 'rating'), body: field(form, 'body') };
	let mbid = '';
	if (event.locals.user) {
		let found: string | null;
		try {
			found = await findMbid();
		} catch {
			return fail(503, { action: 'write', message: REVIEW_MESSAGES.unavailable, values } satisfies ReviewFormResult);
		}
		if (!found) return fail(404, { action: 'write', message: REVIEW_MESSAGES.unknownWork, values } satisfies ReviewFormResult);
		mbid = found;
	}
	const outcome = await actions.write(sessionOf(event), { kind, mbid }, form);
	if (outcome.ok) back(event);
	const { status, message, errors } = outcome as Exclude<typeof outcome, { ok: true }>;
	return fail(status, { action: 'write', message, errors, values: outcome.ok ? undefined : (outcome.values ?? values) } satisfies ReviewFormResult);
}

/** The `delete` form action of a song or album page. */
export async function deleteReview(event: RequestEvent) {
	const form = await formOf(event);
	if (!form) return fail(400, { action: 'delete', message: REVIEW_MESSAGES.notAllowed } satisfies ReviewFormResult);
	const outcome = await actions.remove(sessionOf(event), form);
	if (outcome.ok) back(event);
	const { status, message } = outcome as Exclude<typeof outcome, { ok: true }>;
	const review = typeof form.get('review') === 'string' ? String(form.get('review')).slice(0, 20) : undefined;
	return fail(status, { action: 'delete', message, review } satisfies ReviewFormResult);
}

export interface WorkReviews {
	reviews: ReviewView[];
	count: number;
	average: number | null;
	/** The reads failed: the page says so instead of "no reviews". */
	unavailable: boolean;
}

async function isAdmin(token: string | null): Promise<boolean> {
	if (!token) return false;
	try {
		const { data, error } = await userClient(token).from('admins').select('user_id').limit(1).abortSignal(limit(ADMIN_TIMEOUT_MS));
		return !error && Array.isArray(data) && data.length > 0;
	} catch {
		return false;
	}
}

/** All reviews of a song or album, newest first with the reader's own first (S20a, S20d). */
export async function reviewsOf(kind: WorkKind, mbid: string, locals: App.Locals): Promise<WorkReviews> {
	try {
		const { reader } = clients();
		const feedOf = () => reader.from('review_feed').select(FEED_COLUMNS).eq('kind', kind).eq('mbid', mbid);
		const [feed, own, ratings, admin] = await Promise.all([
			feedOf()
				.order('created_at', { ascending: false })
				.order('id', { ascending: false })
				.limit(PAGE_REVIEWS)
				.abortSignal(limit()),
			// The reader's own review, however old it is.
			locals.user
				? feedOf().eq('user_id', locals.user.id).limit(1).abortSignal(limit())
				: Promise.resolve({ data: [], error: null }),
			reader.from('work_ratings').select('review_count,average_rating').eq('kind', kind).eq('mbid', mbid).limit(1).abortSignal(limit()),
			locals.user ? isAdmin(locals.accessToken) : Promise.resolve(false)
		]);
		const failed = feed.error ?? own.error ?? ratings.error;
		if (failed) throw failed;
		const rows = [...((feed.data ?? []) as unknown as FeedRow[])];
		for (const row of (own.data ?? []) as unknown as FeedRow[]) if (!rows.some((r) => r.id === row.id)) rows.push(row);
		const viewer = locals.user ? { userId: locals.user.id, isAdmin: admin } : null;
		const summary = toRatingSummary((ratings.data?.[0] as { review_count: number; average_rating: number | null }) ?? null);
		return { reviews: toReviewList(rows, viewer, new Date()), ...summary, unavailable: false };
	} catch (cause) {
		logFailure('reading', cause);
		return { reviews: [], count: 0, average: null, unavailable: true };
	}
}

/**
 * The home's reviews (S20e): the latest 4 by anyone, newest first, and on the journal the review
 * of the day, not repeated among them. Only the rows needed are read.
 */
export async function homeReviews(view: HomeView): Promise<{ latest: HomeReview[]; reviewOfTheDay: HomeReview | null; unavailable: boolean }> {
	try {
		const { reader } = clients();
		const feed = () =>
			reader.from('review_feed').select(FEED_COLUMNS).order('created_at', { ascending: false }).order('id', { ascending: false });
		const [latest, fiveStar] = await Promise.all([
			feed().limit(view === 'journal' ? HOME_FEED_LIMIT : HOME_LATEST).abortSignal(limit()),
			view === 'journal'
				? feed().eq('rating', 5).limit(HOME_FIVE_STAR_LIMIT).abortSignal(limit())
				: Promise.resolve({ data: [], error: null })
		]);
		if (latest.error ?? fiveStar.error) throw latest.error ?? fiveStar.error;
		const now = new Date();
		const toHome = (rows: unknown) => ((rows ?? []) as FeedRow[]).map((row) => toHomeReview(row, now));
		const picked = pickHomeReviews(toHome(latest.data), toHome(fiveStar.data));
		return { ...picked, unavailable: false };
	} catch (cause) {
		logFailure('reading the home', cause);
		return { latest: [], reviewOfTheDay: null, unavailable: true };
	}
}
