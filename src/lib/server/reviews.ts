// Writing, editing, deleting and listing reviews (S20a-S20d). Pure: the reads and writes are
// injected, so `node --test` can load this file. Wired to the backend in `reviews.server.ts`.
//
// The works row is saved by the server (privileged); the review itself is written, edited and
// deleted with the user's own token, so row level security decides. An update or delete that
// reaches no row is "not allowed or gone", never a success.

import { initialOf } from '../auth.ts';
import { formatWhen } from '../format.ts';
import {
	REVIEW_MESSAGES,
	readReviewForm,
	readReviewId,
	type FeedRow,
	type ReviewValues,
	type ReviewView
} from '../reviews.ts';

export type { ReviewValues, ReviewView };

export type WorkKind = 'song' | 'album';

/** A Data API write as the rules see it. `rows` is how many rows it reached. */
export type StoreAnswer =
	| { ok: true; rows: number }
	| { ok: false; reason: 'expired' | 'conflict' | 'refused' | 'unavailable' };

export interface ReviewWriter {
	/** The works row id, saved once from what we saved from MusicBrainz; `null` if unknown. */
	saveWork(kind: WorkKind, mbid: string): Promise<number | null>;
	insert(token: string, row: { work_id: number; rating: number; body: string }): Promise<StoreAnswer>;
	update(token: string, userId: string, workId: number, change: { rating: number; body: string }): Promise<StoreAnswer>;
	remove(token: string, reviewId: number): Promise<StoreAnswer>;
}

export interface ReviewSession {
	user: { id: string } | null;
	/** The user's access token, read on the server for this request. */
	token: string | null;
}

export type ActionOutcome =
	| { ok: true }
	| {
			ok: false;
			status: number;
			message: string;
			errors?: { rating?: string; body?: string };
			values?: ReviewValues;
	  };

/** A Data API answer (`{ status, data, error }`) as a `StoreAnswer`. */
export function answerOf(answer: { status: number; data: unknown; error: unknown }): StoreAnswer {
	if (!answer.error) return { ok: true, rows: Array.isArray(answer.data) ? answer.data.length : 0 };
	if (answer.status === 401) return { ok: false, reason: 'expired' };
	if (answer.status === 409) return { ok: false, reason: 'conflict' };
	if (answer.status === 400 || answer.status === 403 || answer.status === 422) return { ok: false, reason: 'refused' };
	return { ok: false, reason: 'unavailable' };
}

async function attempt(run: () => Promise<StoreAnswer>): Promise<StoreAnswer> {
	try {
		return await run();
	} catch {
		return { ok: false, reason: 'unavailable' };
	}
}

const WRITE_FAILURE = {
	expired: [401, REVIEW_MESSAGES.expired],
	refused: [400, REVIEW_MESSAGES.refused],
	unavailable: [503, REVIEW_MESSAGES.unavailable],
	conflict: [409, REVIEW_MESSAGES.notSaved]
} as const;

export function createReviewActions(writer: ReviewWriter) {
	/** Writes the user's review of a work: a new one, or an edit of theirs. */
	async function write(session: ReviewSession, work: { kind: WorkKind; mbid: string }, form: FormData): Promise<ActionOutcome> {
		const read = readReviewForm(form);
		const values = read.ok ? { rating: String(form.get('rating') ?? ''), body: String(form.get('body') ?? '') } : read.values;
		const failed = (status: number, message: string): ActionOutcome => ({ ok: false, status, message, values });
		if (!session.user || !session.token) return failed(401, REVIEW_MESSAGES.signedOut);
		if (!read.ok) return { ok: false, status: 400, message: REVIEW_MESSAGES.invalid, errors: read.errors, values };

		let workId: number | null;
		try {
			workId = await writer.saveWork(work.kind, work.mbid);
		} catch {
			return failed(503, REVIEW_MESSAGES.unavailable);
		}
		if (workId === null) return failed(404, REVIEW_MESSAGES.unknownWork);

		const { token, user } = session;
		const review = { rating: read.rating, body: read.body };
		let answer = await attempt(() => writer.insert(token, { work_id: workId, ...review }));
		// One review per user and work: theirs already exists. Replace it only when they were
		// editing it; a page that could not show it must not overwrite it silently.
		if (!answer.ok && answer.reason === 'conflict') {
			if (form.get('edit') !== '1') return failed(409, REVIEW_MESSAGES.exists);
			answer = await attempt(() => writer.update(token, user.id, workId, review));
			if (answer.ok && answer.rows === 0) return failed(409, REVIEW_MESSAGES.notSaved);
		}
		if (answer.ok) return { ok: true };
		const [status, message] = WRITE_FAILURE[answer.reason];
		return failed(status, message);
	}

	/** Deletes a review: the author's own, or any for an admin (row level security decides). */
	async function remove(session: ReviewSession, form: FormData): Promise<ActionOutcome> {
		if (!session.user || !session.token) return { ok: false, status: 401, message: REVIEW_MESSAGES.deleteSignedOut };
		const id = readReviewId(form.get('review'));
		if (id === null) return { ok: false, status: 400, message: REVIEW_MESSAGES.notAllowed };
		const { token } = session;
		const answer = await attempt(() => writer.remove(token, id));
		if (answer.ok) {
			return answer.rows > 0 ? { ok: true } : { ok: false, status: 404, message: REVIEW_MESSAGES.notAllowed };
		}
		if (answer.reason === 'expired') return { ok: false, status: 401, message: REVIEW_MESSAGES.deleteExpired };
		if (answer.reason === 'unavailable') return { ok: false, status: 503, message: REVIEW_MESSAGES.deleteUnavailable };
		return { ok: false, status: 404, message: REVIEW_MESSAGES.notAllowed };
	}

	return { write, remove };
}

/** Edits later than this after writing show "edited". */
const EDIT_GRACE_MS = 60_000;

/**
 * The reviews of a work, newest first, with the reader's own first. The author may edit and
 * delete theirs; an admin may delete any.
 */
export function toReviewList(rows: FeedRow[], viewer: { userId: string; isAdmin: boolean } | null, now: Date): ReviewView[] {
	const time = (r: FeedRow) => new Date(r.created_at).getTime();
	const sorted = [...rows].sort((a, b) => time(b) - time(a) || b.id - a.id);
	const views = sorted.map((row): ReviewView => {
		const created = new Date(row.created_at);
		const mine = !!viewer && row.user_id === viewer.userId;
		return {
			id: Number(row.id),
			author: row.author,
			initial: initialOf(row.author),
			rating: Number(row.rating),
			body: row.body,
			when: formatWhen(created, now),
			iso: created.toISOString(),
			edited: new Date(row.updated_at).getTime() - created.getTime() > EDIT_GRACE_MS,
			mine,
			canDelete: mine || !!viewer?.isAdmin
		};
	});
	return [...views.filter((v) => v.mine), ...views.filter((v) => !v.mine)];
}

/** Count and average from the `work_ratings` view; none without reviews. */
export function toRatingSummary(
	row: { review_count: number | string; average_rating: number | string | null } | null
): { count: number; average: number | null } {
	const count = Number(row?.review_count) || 0;
	if (!row || count === 0 || row.average_rating === null) return { count: 0, average: null };
	return { count, average: Number(row.average_rating) };
}
