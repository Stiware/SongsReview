// The home (S16): the latest reviews by anyone (S16b, S20e) and the most listened albums nobody
// has reviewed yet (S16c). Pure, with no `$lib`/`$app` imports, so `node --test` can load it.

import { albumPath, songPath } from './browse.ts';
import { formatWhen } from './format.ts';
import { textLength, type FeedRow } from './reviews.ts';

/** How many of the latest reviews the home shows (S16b). */
export const HOME_LATEST = 4;
/** How many popular albums the home shows (S16c). */
export const HOME_POPULAR = 6;
/** Most rows one read answers. */
const READ_MAX = 1000;

/** How many of the most listened albums to read so that `HOME_POPULAR` remain once the reviewed ones are left out. */
export function popularReadSize(reviewedAlbums: number): number {
	return Math.min(HOME_POPULAR + reviewedAlbums, READ_MAX);
}

/** The first `HOME_POPULAR` albums, most listened first, without the reviewed ones. */
export function pickPopularAlbums<T extends { mbid: string }>(mostListened: T[], reviewed: ReadonlySet<string>): T[] {
	return mostListened.filter((album) => !reviewed.has(album.mbid)).slice(0, HOME_POPULAR);
}

/** Characters of a review the home shows: a few lines; the page clamps the rest. */
const EXCERPT_LENGTH = 180;

/** The start of a review on one line, cut at a word when it is long. */
export function excerpt(text: string): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (textLength(flat) <= EXCERPT_LENGTH) return flat;
	const cut = Array.from(flat).slice(0, EXCERPT_LENGTH).join('');
	const space = cut.lastIndexOf(' ');
	return `${(space > EXCERPT_LENGTH / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** A review as the home shows it; `when` is already formatted on the server. */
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
