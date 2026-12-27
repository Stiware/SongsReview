// Which home page a visitor gets (S16a) and the reviews it shows (S20e). Pure, with no
// `$lib`/`$app` imports, so `node --test` can load it.

import { albumPath, songPath } from './browse.ts';
import { formatWhen, textLength, type FeedRow } from './reviews.ts';

export type HomeView = 'journal' | 'search';

/** A review this recent, or newer, shows the review journal: 5 days, inclusive. */
export const RECENT_REVIEW_MS = 5 * 24 * 60 * 60 * 1000;

/**
 * "journal" when the user's latest review is at most 5 days old (a future date counts as
 * recent), "search" when there is none or it is older.
 */
export function chooseHome(latestReview: Date | null, now: Date): HomeView {
	if (latestReview === null) return 'search';
	const age = now.getTime() - latestReview.getTime();
	if (Number.isNaN(age)) return 'search';
	return age <= RECENT_REVIEW_MS ? 'journal' : 'search';
}

/** "Review of the day": the first 5-star review after the newest one (newest first). */
export function pickReviewOfTheDay<T extends { rating: number }>(newestFirst: T[]): T | null {
	return newestFirst.slice(1).find((review) => review.rating === 5) ?? null;
}

/** How many of the latest reviews both homes show (S20e). */
export const HOME_LATEST = 4;
/** Rows the journal reads: the latest 4 plus one, in case the review of the day is among them. */
export const HOME_FEED_LIMIT = HOME_LATEST + 1;
/** 5-star rows the journal reads: the newest review may be one, and it is never the review of the day. */
export const HOME_FIVE_STAR_LIMIT = 2;

/**
 * The review of the day (its rule over every review, newest first) and the latest 4 without it.
 * `latest`: the newest reviews, newest first, at least `HOME_FEED_LIMIT` when there are that
 * many; `fiveStar`: the newest 5-star reviews, at least `HOME_FIVE_STAR_LIMIT`.
 */
export function pickHomeReviews<T extends { id: number; rating: number }>(
	latest: T[],
	fiveStar: T[]
): { reviewOfTheDay: T | null; latest: T[] } {
	const newest = latest[0];
	const reviewOfTheDay = newest ? pickReviewOfTheDay([newest, ...fiveStar.filter((r) => r.id !== newest.id)]) : null;
	return {
		reviewOfTheDay,
		latest: latest.filter((r) => r.id !== reviewOfTheDay?.id).slice(0, HOME_LATEST)
	};
}

/** Characters of a review the homes show: about two lines; the page clamps the rest. */
const EXCERPT_LENGTH = 180;

/** The start of a review on one line, cut at a word when it is long. */
export function excerpt(text: string): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (textLength(flat) <= EXCERPT_LENGTH) return flat;
	const cut = Array.from(flat).slice(0, EXCERPT_LENGTH).join('');
	const space = cut.lastIndexOf(' ');
	return `${(space > EXCERPT_LENGTH / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** A review as the home pages show it; `when` is already formatted on the server. */
export interface HomeReview {
	id: number;
	rating: number;
	author: string;
	/** The start of the text (`excerpt`). */
	text: string;
	when: string;
	work: { kind: 'song' | 'album'; title: string; artist: string; album: string | null; coverUrl: string | null; href: string };
}

export function toHomeReview(row: FeedRow, now: Date): HomeReview {
	return {
		id: Number(row.id),
		rating: Number(row.rating),
		author: row.author,
		text: excerpt(row.body),
		when: formatWhen(new Date(row.created_at), now),
		work: {
			kind: row.kind,
			title: row.title,
			artist: row.artist,
			album: row.album ?? null,
			coverUrl: row.cover_url ?? null,
			href: row.kind === 'album' ? albumPath(row.slug, row.mbid) : songPath(row.mbid)
		}
	};
}
