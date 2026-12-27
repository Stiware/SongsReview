// Browsing the saved catalog (S17): addresses, paging, track lists from MusicBrainz and
// the process-wide track-list loader. Pure logic: no `$lib`/`$app` imports, so plain
// `node --test` can load this file and the browser can use the address helpers.
// Reads and writes live in `browse.server.ts`.

export const PAGE_SIZE = 48;
/** How long an album without a usable MusicBrainz release is not asked again. */
export const ALBUM_NOT_RETRIED_MS = 6 * 60 * 60_000;
/** How long a fetched list is kept in memory, in case the saved copy is not visible yet. */
export const TRACKS_KEPT_MS = 10 * 60_000;
const MEMORY_MAX = 500;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isMbid(value: string): boolean {
	return UUID.test(value);
}

// Letters unaccent turns into more than an accent-free letter.
const SPECIAL: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };

/**
 * The database's `slugify` ("Beyoncé" -> "beyonce"): lower case, accents of Latin letters
 * dropped, letters of any other alphabet kept, everything else a single dash. The server
 * corrects the rare difference by redirecting album addresses to their canonical form.
 */
export function slugify(value: string): string {
	return value
		.toLowerCase()
		.normalize('NFD')
		.replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
		.normalize('NFC')
		.replace(/[ßæœøłđðþı]/g, (c) => SPECIAL[c])
		.replace(/[^\p{L}\p{N}]+/gu, '-')
		.replace(/^-+|-+$/g, '');
}

/** `/albums/<slug>-<first 8 characters of the mbid>`, or the full mbid when the slug is empty. */
export function albumPath(slug: string, mbid: string): string {
	return `/albums/${slug ? `${encodeURIComponent(slug)}-${mbid.slice(0, 8)}` : mbid}`;
}

export function artistPath(slug: string): string {
	return `/artists/${encodeURIComponent(slug)}`;
}

export function songPath(id: string | number): string {
	return `/songs/${id}`;
}

/** "Drake feat. The Weeknd" belongs to Drake; the same rule as `main_artist` in the database. */
export function mainArtist(credit: string): string {
	return credit.replace(/\s+\(?(feat\.|ft\.|featuring)\s.*$/i, '');
}

/** Control characters never belong in an address; Postgres refuses the null one. */
const CONTROL = /\p{Cc}/u;

/** Artists with a page of their own (the catalog leaves out unknown and Various Artists). */
export function hasArtistPage(slug: string | null | undefined): slug is string {
	return !!slug && slug !== 'various-artists' && !CONTROL.test(slug);
}

export interface AlbumAddress {
	slug: string;
	/** First 8 characters of the mbid, lower case. */
	prefix: string | null;
	mbid: string | null;
}

/** Reads an album address (decoded route parameter); `null` when it cannot name one. */
export function parseAlbumAddress(param: string): AlbumAddress | null {
	if (CONTROL.test(param)) return null;
	const value = param.trim().normalize('NFC');
	if (value === '') return null;
	if (isMbid(value)) return { slug: '', prefix: null, mbid: value.toLowerCase() };
	const m = /^(.+)-([0-9a-f]{8})$/i.exec(value);
	if (m) return { slug: m[1], prefix: m[2].toLowerCase(), mbid: null };
	return { slug: value, prefix: null, mbid: null };
}

export type SongId = { mbid: string };

/** An mbid is a saved song; anything else is `null`. */
export function parseSongId(param: string): SongId | null {
	if (isMbid(param)) return { mbid: param.toLowerCase() };
	return null;
}

/** `?page=` value: 1 when missing, `null` when it is not a whole number from 1. */
export function parsePage(value: string | null): number | null {
	if (value === null || value === '') return 1;
	return /^[1-9]\d{0,5}$/.test(value) ? Number(value) : null;
}

export interface PageInfo {
	page: number;
	pages: number;
	total: number;
	/** Row range for this page, both ends included. */
	from: number;
	to: number;
	previous: string | null;
	next: string | null;
}

export function pageInfo(total: number, page: number, path: string): PageInfo {
	const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
	const href = (p: number) => (p === 1 ? path : `${path}?page=${p}`);
	return {
		page,
		pages,
		total,
		from: (page - 1) * PAGE_SIZE,
		to: page * PAGE_SIZE - 1,
		previous: page > 1 ? href(Math.min(page - 1, pages)) : null,
		next: page < pages ? href(page + 1) : null
	};
}

export interface ArtistPhoto {
	imageUrl: string;
	/** Wikimedia Commons file page of the photo, for the credit link. */
	credit: string;
}

const COMMONS = 'https://commons.wikimedia.org/wiki/';
const PHOTOS: Record<string, string> = {
	'the-weeknd': 'The_Weeknd_Portrait_by_Brian_Ziff.jpg',
	queen: 'Queen_A_Night_At_The_Opera_%281975_Elektra_publicity_photo_02%29.jpg',
	'led-zeppelin': 'LedZeppelinmontage.jpg',
	eagles: 'Eagles.jpg',
	eminem: 'Eminem_DJ_Hero.jpg',
	nirvana: 'Nirvana_around_1992.jpg',
	'michael-jackson': 'Michael_Jackson_1983_%283x4_cropped%29_%28contrast%29.jpg',
	adele: 'Adele_2016.jpg'
};

/** The credited Wikimedia Commons photo MusicBrainz links for this artist, if we have one. */
export function artistPhoto(slug: string): ArtistPhoto | null {
	const file = Object.hasOwn(PHOTOS, slug) ? PHOTOS[slug] : null;
	return file ? { imageUrl: `${COMMONS}Special:FilePath/${file}?width=500`, credit: `${COMMONS}File:${file}` } : null;
}

/** "4:54" or "1:02:05"; `null` when unknown. */
export function formatDuration(ms: number | null | undefined): string | null {
	if (!ms || ms <= 0) return null;
	const total = Math.round(ms / 1000);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = String(total % 60).padStart(2, '0');
	return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

// ---------------------------------------------------------------- most reviewed (S22b)

/** Most reviewed albums or artists shown above the most famous, on the first page only. */
export const REVIEWED_LIMIT = 12;

/** A row of the `work_ratings` view. */
export interface RatingRow {
	work_id: number;
	review_count: number | string;
	average_rating: number | string | null;
}

/** The `works` columns a reviewed album needs. */
export interface ReviewedWorkRow {
	id: number;
	mbid: string;
	slug: string;
	title: string;
	artist: string;
	cover_url: string | null;
}

export interface ReviewedAlbum {
	mbid: string;
	title: string;
	artist: string;
	coverUrl: string | null;
	href: string;
	reviewCount: number;
	average: number | null;
}

const averageOf = (value: number | string | null) => (value === null || value === '' ? null : Number(value));

/**
 * Reviewed albums from their ratings and `works` rows (so an album stays listed after its
 * catalog row expires): most reviews first, then the best average, at most 12. A rating
 * without its works row is left out.
 */
export function reviewedAlbums(ratings: RatingRow[], works: ReviewedWorkRow[]): ReviewedAlbum[] {
	const byId = new Map(works.map((w) => [Number(w.id), w]));
	const list: ReviewedAlbum[] = [];
	for (const r of ratings) {
		const w = byId.get(Number(r.work_id));
		if (!w) continue;
		list.push({
			mbid: w.mbid,
			title: w.title,
			artist: w.artist,
			coverUrl: w.cover_url ?? null,
			href: albumPath(w.slug, w.mbid),
			reviewCount: Number(r.review_count) || 0,
			average: averageOf(r.average_rating)
		});
	}
	return list
		.sort((a, b) => b.reviewCount - a.reviewCount || (b.average ?? 0) - (a.average ?? 0))
		.slice(0, REVIEWED_LIMIT);
}

/** A row of `reviewed_artists(max_results)`. */
export interface ReviewedArtistRow {
	slug: string;
	name: string;
	cover_url: string | null;
	review_count: number | string;
	average_rating: number | string | null;
}

export interface ReviewedArtist {
	slug: string;
	name: string;
	/** The credited Wikimedia photo, else the cover of what was reviewed. */
	imageUrl: string | null;
	href: string;
	reviewCount: number;
	average: number | null;
}

/** Reviewed artists in the database's order, at most 12, only those with a page of their own. */
export function reviewedArtists(rows: ReviewedArtistRow[]): ReviewedArtist[] {
	return rows
		.filter((r) => hasArtistPage(r.slug))
		.slice(0, REVIEWED_LIMIT)
		.map((r) => ({
			slug: r.slug,
			name: r.name,
			imageUrl: artistPhoto(r.slug)?.imageUrl ?? r.cover_url ?? null,
			href: artistPath(r.slug),
			reviewCount: Number(r.review_count) || 0,
			average: averageOf(r.average_rating)
		}));
}

/** Saved songs of an artist whose album is not among the artist's saved albums. */
export function otherSongs<S extends { albumSlug: string | null }>(songs: S[], albums: { slug: string }[]): S[] {
	const saved = new Set(albums.map((a) => a.slug));
	return songs.filter((s) => !s.albumSlug || !saved.has(s.albumSlug));
}

/** A title compared loosely: case, accents and repeated spaces ignored. */
function titleKey(title: string): string {
	return title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Saved songs of an album that its track list leaves out (S19c), in their order: not the same
 * recording and not the same title (case, accents and spaces ignored) as any track.
 */
export function alsoSaved<S extends { mbid: string; title: string }>(
	songs: S[],
	tracks: { mbid: string; title: string }[]
): S[] {
	const ids = new Set(tracks.map((t) => t.mbid));
	const titles = new Set(tracks.map((t) => titleKey(t.title)));
	return songs.filter((s) => !ids.has(s.mbid) && !titles.has(titleKey(s.title)));
}

/**
 * Which album a song found in several saved track lists shows (S19d): the most listened of
 * those albums that are visible (saved and not expired), ties by album id; without one, the
 * track of the lowest album id and no album. The same rows give the same answer in any order.
 */
export function pickSongAlbum<T extends { albumMbid: string }, A extends { mbid: string; listenCount: number }>(
	tracks: T[],
	visibleAlbums: A[]
): { track: T; album: A | null } | null {
	if (tracks.length === 0) return null;
	const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
	const candidates = new Set(tracks.map((t) => t.albumMbid));
	const album =
		[...visibleAlbums]
			.filter((a) => candidates.has(a.mbid))
			.sort((a, b) => b.listenCount - a.listenCount || byId(a.mbid, b.mbid))[0] ?? null;
	const ordered = [...tracks].sort((a, b) => byId(a.albumMbid, b.albumMbid));
	const track = (album && ordered.find((t) => t.albumMbid === album.mbid)) || ordered[0];
	return { track, album };
}

// ---------------------------------------------------------------- track lists (S17h)

export interface Track {
	disc: number;
	position: number;
	/** Recording MBID. */
	mbid: string;
	title: string;
	artist: string;
	lengthMs: number | null;
}

export type MusicBrainzAnswer =
	| { ok: true; body: unknown }
	| { ok: false; status: number; message?: string };

export type MusicBrainzGet = (path: string, params: Record<string, string>) => Promise<MusicBrainzAnswer>;

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const whole = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);

function creditName(credits: unknown): string {
	return list(credits)
		.filter(isObject)
		.map((c) => text(c.name) + text(c.joinphrase))
		.join('')
		.trim();
}

/**
 * The id of the earliest Official release; one with a date beats one without, and a full
 * date beats a bare year of the same year. `null` when none is Official.
 */
export function pickRelease(releases: unknown[]): string | null {
	const official = releases.filter((r): r is Raw => isObject(r) && r.status === 'Official' && text(r.id) !== '');
	const key = (r: Raw) => (text(r.date) || '').padEnd(10, '~') || '~';
	let best: Raw | null = null;
	for (const r of official) if (!best || key(r) < key(best)) best = r;
	return best ? text(best.id) : null;
}

/** Tracks of a release lookup (`inc=recordings artist-credits`), without video or data tracks. */
export function tracksFromRelease(body: unknown): Track[] {
	if (!isObject(body)) return [];
	const albumArtist = creditName(body['artist-credit']);
	const tracks: Track[] = [];
	for (const medium of list(body.media).filter(isObject)) {
		const disc = whole(medium.position);
		if (!disc || disc > 32767) continue;
		// `data-tracks` and `pregap` are left out on purpose.
		for (const t of list(medium.tracks).filter(isObject)) {
			const recording = isObject(t.recording) ? t.recording : {};
			const position = whole(t.position);
			const mbid = text(recording.id);
			const title = (text(t.title) || text(recording.title)).trim().slice(0, 500);
			if (recording.video === true || !position || position > 32767 || !mbid || !title) continue;
			const artist = (creditName(t['artist-credit']) || creditName(recording['artist-credit']) || albumArtist).slice(0, 500);
			tracks.push({ disc, position, mbid, title, artist, lengthMs: whole(t.length) ?? whole(recording.length) });
		}
	}
	return tracks;
}

export type TrackOutcome =
	| { status: 'ok'; tracks: Track[] }
	/** MusicBrainz has no Official release with tracks for this album. */
	| { status: 'none' }
	/** MusicBrainz is busy or failed; the next view tries again. */
	| { status: 'unavailable' }
	/** This visitor asked for too many lists in a minute (S24). */
	| { status: 'limited' };

/** What an album page knows about its list; `pending` means the page still has to ask. */
export type TrackState = TrackOutcome | { status: 'pending' };

export interface TrackLoaderDeps {
	get: MusicBrainzGet;
	/** Saves the list; a failure never breaks the answer. */
	save: (album: string, tracks: Track[]) => Promise<void>;
	now?: () => number;
}

/**
 * Fetches an album's track list from MusicBrainz in two requests at most: its Official
 * releases, then the earliest one's recordings. Visitors asking for the same album at the
 * same time share one lookup; albums without a usable release are not asked again for a
 * while, and fetched lists are kept briefly so a second visit never asks twice.
 */
export function createTrackLoader(deps: TrackLoaderDeps) {
	const now = deps.now ?? Date.now;
	const running = new Map<string, Promise<TrackOutcome>>();
	const remembered = new Map<string, { until: number; outcome: TrackOutcome }>();

	function remember(album: string, outcome: TrackOutcome, ms: number) {
		remembered.delete(album);
		remembered.set(album, { until: now() + ms, outcome });
		while (remembered.size > MEMORY_MAX) remembered.delete(remembered.keys().next().value as string);
	}

	async function lookup(album: string): Promise<TrackOutcome> {
		const releases = await deps.get('release', { 'release-group': album, status: 'official', limit: '100' });
		if (!releases.ok) return { status: 'unavailable' };
		const id = pickRelease(isObject(releases.body) ? list(releases.body.releases) : []);
		if (!id) return { status: 'none' };
		const release = await deps.get(`release/${id}`, { inc: 'recordings artist-credits' });
		if (!release.ok) return { status: 'unavailable' };
		const tracks = tracksFromRelease(release.body);
		if (tracks.length === 0) return { status: 'none' };
		try {
			await deps.save(album, tracks);
		} catch {
			// The page shows the list anyway; the next process asks MusicBrainz again.
		}
		return { status: 'ok', tracks };
	}

	function load(album: string): Promise<TrackOutcome> {
		const kept = remembered.get(album);
		if (kept && kept.until > now()) return Promise.resolve(kept.outcome);
		const pending = running.get(album);
		if (pending) return pending;
		const job = lookup(album)
			.catch((): TrackOutcome => ({ status: 'unavailable' }))
			.then((outcome) => {
				if (outcome.status === 'none') remember(album, outcome, ALBUM_NOT_RETRIED_MS);
				if (outcome.status === 'ok') remember(album, outcome, TRACKS_KEPT_MS);
				return outcome;
			})
			.finally(() => running.delete(album));
		running.set(album, job);
		return job;
	}

	/** What this process already knows about the album, without asking MusicBrainz. */
	function known(album: string): TrackOutcome | null {
		const kept = remembered.get(album);
		return kept && kept.until > now() ? kept.outcome : null;
	}

	return { load, known };
}
