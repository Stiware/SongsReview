// Review rules shared by the server and the browser (S20a, S20b): the form, its limits and
// messages, and dates. Pure, with no `$lib`/`$app` imports, so `node --test` can load it.

import { hasVisibleText } from './auth.ts';

/** Longest review, in characters (code points), as the database counts them. */
export const MAX_REVIEW_LENGTH = 2000;
export const RATINGS = [1, 2, 3, 4, 5] as const;

export const REVIEW_MESSAGES = {
	signedOut: 'Sign in to write a review.',
	rating: 'Choose a rating from 1 to 5 stars.',
	empty: 'Write a few words about it.',
	tooLong: (n: number) => `Reviews can have up to ${MAX_REVIEW_LENGTH} characters; this one has ${n}.`,
	invalid: 'Please check the highlighted fields.',
	unknownWork: "We can't find this song or album in our catalog, so it can't be reviewed yet.",
	expired: 'Your session has expired. Sign in again to save your review; your text is kept below.',
	unavailable: "We couldn't save your review right now. Please try again in a moment; your text is kept below.",
	refused: 'Your review was not accepted. Please check the rating and the text.',
	notSaved: 'Your review could not be saved: it was changed or deleted meanwhile. Please try again.',
	exists: 'You already reviewed this. Your text below has not been saved: save again to replace your earlier review.',
	deleteSignedOut: 'Sign in to delete your review.',
	deleteExpired: 'Your session has expired. Sign in again to delete the review.',
	notAllowed: 'That review is not yours, or it was already deleted.',
	deleteUnavailable: "We couldn't delete the review right now. Please try again in a moment."
} as const;

/** Length in characters (code points), as `char_length` counts it. */
export function textLength(value: string): number {
	let n = 0;
	for (const _ of value) n++;
	return n;
}

/** What the visitor typed, kept to show the form again. */
export interface ReviewValues {
	rating: string;
	body: string;
}

export type ReviewForm =
	| { ok: true; rating: number; body: string }
	| { ok: false; errors: { rating?: string; body?: string }; values: ReviewValues };

interface FormLike {
	get(name: string): unknown;
	getAll(name: string): unknown[];
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * Reads the review form: `rating` exactly "1" to "5", `body` with at least one visible character
 * and at most 2000 characters once CR LF line breaks are one and the ends are trimmed.
 */
export function readReviewForm(form: FormLike): ReviewForm {
	const values = { rating: text(form.get('rating')), body: text(form.get('body')) };
	const errors: { rating?: string; body?: string } = {};
	// Each field comes exactly once: which of two values was meant is not ours to guess.
	const once = (name: string) => form.getAll(name).length === 1;
	const rating = once('rating') && /^[1-5]$/.test(values.rating) ? Number(values.rating) : null;
	if (rating === null) errors.rating = REVIEW_MESSAGES.rating;
	const body = values.body.replace(/\r\n?/g, '\n').trim();
	const length = textLength(body);
	if (!once('body') || !hasVisibleText(body)) errors.body = REVIEW_MESSAGES.empty;
	else if (length > MAX_REVIEW_LENGTH) errors.body = REVIEW_MESSAGES.tooLong(length);
	if (rating === null || errors.body) return { ok: false, errors, values };
	return { ok: true, rating, body };
}

/** A review id from a form: a positive whole number, or `null`. */
export function readReviewId(value: unknown): number | null {
	return typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null;
}

const DAY_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** "just now", "5m ago", "3h ago", "2d ago", then "Dec 1, 2026". Written once, on the server. */
export function formatWhen(date: Date, now: Date): string {
	const ms = Math.max(0, now.getTime() - date.getTime());
	const minutes = Math.floor(ms / 60_000);
	if (minutes < 1) return 'just now';
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h ago`;
	const days = Math.floor(hours / 24);
	if (days < 7) return `${days}d ago`;
	return DAY_FORMAT.format(date);
}

/** A row of the `review_feed` view. */
export interface FeedRow {
	id: number;
	user_id: string;
	rating: number;
	body: string;
	created_at: string;
	updated_at: string;
	work_id: number;
	kind: 'song' | 'album';
	mbid: string;
	title: string;
	artist: string;
	slug: string;
	cover_url: string | null;
	album: string | null;
	author: string;
}

/** The feed columns the pages read. */
export const FEED_COLUMNS =
	'id,user_id,rating,body,created_at,updated_at,work_id,kind,mbid,title,artist,slug,cover_url,album,author';

/** A review as the song and album pages show it. */
export interface ReviewView {
	id: number;
	author: string;
	initial: string;
	rating: number;
	body: string;
	/** Written once, on the server. */
	when: string;
	iso: string;
	edited: boolean;
	mine: boolean;
	canDelete: boolean;
}
