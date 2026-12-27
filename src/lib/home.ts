// Which home page a visitor gets (S16a). Pure, with no `$lib`/`$app` imports, so
// `node --test` can load it.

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

/** A sample review as the home pages show it; `when` is already formatted on the server. */
export interface HomeReview {
	id: number;
	rating: number;
	author: string;
	text: string;
	when: string;
	song: { id: number; title: string; artist: string; album: string; coverUrl: string };
}
