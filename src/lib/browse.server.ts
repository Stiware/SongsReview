// Reads and writes for browsing the saved catalog (S17). Server side only.
// Reads use the publishable key (row level security hides expired rows); track lists are
// saved with the service_role writer. MusicBrainz is reached only through the shared
// process-wide queue of `$lib/server/catalog` (S12b).

import { error } from '@sveltejs/kit';
import { backendClients, musicbrainzGet } from '$lib/server/catalog';
import {
	PAGE_SIZE,
	REVIEWED_LIMIT,
	albumPath,
	artistPath,
	artistPhoto,
	createTrackLoader,
	hasArtistPage,
	mainArtist,
	pageInfo,
	parseAlbumAddress,
	pickSongAlbum,
	reviewedAlbums,
	reviewedArtists,
	songPath,
	type ArtistPhoto,
	type RatingRow,
	type ReviewedAlbum,
	type ReviewedArtist,
	type ReviewedArtistRow,
	type ReviewedWorkRow,
	type PageInfo,
	type Track,
	type TrackOutcome
} from '$lib/browse';
import { pickPopularAlbums, popularReadSize } from '$lib/home';

export const CATALOG_UNAVAILABLE = 'El catálogo de música no está disponible en este momento. Inténtalo de nuevo en unos segundos.';
const READ_TIMEOUT_MS = 5000;
const COLUMNS = 'mbid,title,artist,artist_slug,slug,album,album_slug,cover_url,listen_count';

export interface AlbumSummary {
	mbid: string;
	slug: string;
	title: string;
	artist: string;
	artistSlug: string;
	coverUrl: string | null;
	href: string;
}

export interface SongSummary {
	mbid: string;
	title: string;
	artist: string;
	artistSlug: string;
	album: string | null;
	albumSlug: string | null;
	coverUrl: string | null;
	href: string;
}

export interface ArtistSummary {
	slug: string;
	name: string;
	albumCount: number;
	songCount: number;
	coverUrl: string | null;
	photo: ArtistPhoto | null;
	href: string;
}

interface ItemRow {
	mbid: string;
	title: string;
	artist: string;
	artist_slug: string;
	slug: string;
	album: string | null;
	album_slug: string | null;
	cover_url: string | null;
	listen_count: number | string;
}

interface ArtistRow {
	slug: string;
	name: string;
	album_count: number;
	song_count: number;
	listen_count: number | string;
	// `returns table` columns are typed non-null even when they can be null.
	cover_url: string | null;
	total: number;
}

interface TrackRow {
	album_mbid: string;
	disc: number;
	position: number;
	mbid: string;
	title: string;
	artist: string;
	length_ms: number | null;
}

function clients() {
	const db = backendClients();
	if (!db) error(503, CATALOG_UNAVAILABLE);
	return db;
}

type Answer = { data: unknown; error: unknown; count?: number | null };

/** Runs one read with a time limit; any failure answers 503. */
async function read<T>(query: { abortSignal(signal: AbortSignal): PromiseLike<Answer> }): Promise<{ rows: T[]; count: number }> {
	let answer: Answer;
	try {
		answer = await query.abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));
	} catch {
		error(503, CATALOG_UNAVAILABLE);
	}
	if (answer.error) {
		// A page past the last one ("range not satisfiable") is an empty page, not a failure.
		if ((answer.error as { code?: string }).code === 'PGRST103') return { rows: [], count: 0 };
		error(503, CATALOG_UNAVAILABLE);
	}
	const rows = Array.isArray(answer.data) ? (answer.data as T[]) : [];
	return { rows, count: answer.count ?? rows.length };
}

function toAlbum(row: ItemRow): AlbumSummary {
	return {
		mbid: row.mbid,
		slug: row.slug,
		title: row.title,
		artist: row.artist,
		artistSlug: row.artist_slug,
		coverUrl: row.cover_url ?? null,
		href: albumPath(row.slug, row.mbid)
	};
}

function toSong(row: ItemRow): SongSummary {
	return {
		mbid: row.mbid,
		title: row.title,
		artist: row.artist,
		artistSlug: row.artist_slug,
		album: row.album ?? null,
		albumSlug: row.album_slug ?? null,
		coverUrl: row.cover_url ?? null,
		href: songPath(row.mbid)
	};
}

function toArtist(row: ArtistRow): ArtistSummary {
	return {
		slug: row.slug,
		name: row.name,
		albumCount: Number(row.album_count) || 0,
		songCount: Number(row.song_count) || 0,
		coverUrl: row.cover_url ?? null,
		photo: artistPhoto(row.slug),
		href: artistPath(row.slug)
	};
}

function toTrack(row: TrackRow): Track {
	return {
		disc: row.disc,
		position: row.position,
		mbid: row.mbid,
		title: row.title,
		artist: row.artist,
		lengthMs: row.length_ms ?? null
	};
}

const items = () => clients().reader.from('catalog_items');

/** One page of saved albums, most listened first; `null` past the last page. */
export async function listAlbums(page: number): Promise<{ albums: AlbumSummary[]; paging: PageInfo } | null> {
	const first = (page - 1) * PAGE_SIZE;
	const { rows, count } = await read<ItemRow>(
		items()
			.select(COLUMNS, { count: 'exact' })
			.eq('kind', 'album')
			.order('listen_count', { ascending: false })
			.order('mbid')
			.range(first, first + PAGE_SIZE - 1)
	);
	if (rows.length === 0 && page > 1) return null;
	return { albums: rows.map(toAlbum), paging: pageInfo(count, page, '/albums') };
}

/** One page of the catalog's artists, most listened first; `null` past the last page. */
export async function listArtists(page: number): Promise<{ artists: ArtistSummary[]; paging: PageInfo } | null> {
	const { rows } = await read<ArtistRow>(
		clients().reader.rpc('catalog_artists', { max_results: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE })
	);
	if (rows.length === 0 && page > 1) return null;
	return { artists: rows.map(toArtist), paging: pageInfo(Number(rows[0]?.total) || 0, page, '/artists') };
}

async function findArtist(slug: string): Promise<ArtistSummary | null> {
	const { rows } = await read<ArtistRow>(clients().reader.rpc('catalog_artists', { only_slug: slug, max_results: 1 }));
	return rows[0] ? toArtist(rows[0]) : null;
}

/** An artist with their saved albums and saved songs, or `null`. */
export async function getArtist(slug: string) {
	if (!hasArtistPage(slug)) return null;
	const [artist, reviewed, albums, songs] = await Promise.all([
		findArtist(slug),
		// What was reviewed stays, though its catalog rows expire (S20d).
		read<WorkRow & { kind: 'song' | 'album' }>(
			clients().reader.from('works').select(`kind,${WORK_COLUMNS}`).eq('artist_slug', slug).order('id').limit(500)
		),
		read<ItemRow>(
			items().select(COLUMNS).eq('kind', 'album').eq('artist_slug', slug)
				.order('listen_count', { ascending: false }).order('mbid').limit(200)
		),
		read<ItemRow>(
			items().select(COLUMNS).eq('kind', 'song').eq('artist_slug', slug)
				.order('listen_count', { ascending: false }).order('mbid').limit(500)
		)
	]);
	const merged = (kind: 'song' | 'album', saved: ItemRow[]) => {
		const ids = new Set(saved.map((row) => row.mbid));
		return [...saved, ...reviewed.rows.filter((w) => w.kind === kind && !ids.has(w.mbid)).map(fromWork)];
	};
	const allAlbums = merged('album', albums.rows).map(toAlbum);
	const allSongs = merged('song', songs.rows).map(toSong);
	const first = allAlbums[0] ?? allSongs[0];
	if (!first) return null;
	// Counts and lists agree, with or without catalog rows.
	const summary: ArtistSummary = {
		...(artist ?? {
			slug,
			name: mainArtist(first.artist),
			coverUrl: first.coverUrl,
			photo: artistPhoto(slug),
			href: artistPath(slug)
		}),
		albumCount: Math.max(allAlbums.length, artist?.albumCount ?? 0),
		songCount: Math.max(allSongs.length, artist?.songCount ?? 0)
	};
	return { artist: summary, albums: allAlbums, songs: allSongs };
}

/** One line in the server log for a part of a page that failed and was left out. */
function logPart(what: string, cause: unknown) {
	const { status, message } = (cause ?? {}) as { status?: number; message?: string };
	console.error(`browse: ${what} failed`, { status, message: String(message ?? cause).slice(0, 200) });
}

/**
 * The most reviewed albums (S22b), from `work_ratings` and `works`, so an album stays listed
 * after its catalog row expires. Never throws: `unavailable` when the reads failed.
 */
export async function mostReviewedAlbums(): Promise<{ albums: ReviewedAlbum[]; unavailable: boolean }> {
	try {
		const db = backendClients();
		if (!db) throw new Error('backend not configured');
		const ratings = await read<RatingRow>(
			db.reader.from('work_ratings').select('work_id,review_count,average_rating').eq('kind', 'album')
				.order('review_count', { ascending: false }).order('average_rating', { ascending: false })
				.order('work_id', { ascending: false }).limit(REVIEWED_LIMIT)
		);
		if (ratings.rows.length === 0) return { albums: [], unavailable: false };
		const works = await read<ReviewedWorkRow>(
			db.reader.from('works').select('id,mbid,slug,title,artist,cover_url').eq('kind', 'album')
				.in('id', ratings.rows.map((r) => r.work_id)).limit(REVIEWED_LIMIT)
		);
		return { albums: reviewedAlbums(ratings.rows, works.rows), unavailable: false };
	} catch (cause) {
		logPart('most reviewed albums', cause);
		return { albums: [], unavailable: true };
	}
}

/** The most reviewed artists (S22b). Never throws: `unavailable` when the read failed. */
export async function mostReviewedArtists(): Promise<{ artists: ReviewedArtist[]; unavailable: boolean }> {
	try {
		const db = backendClients();
		if (!db) throw new Error('backend not configured');
		const { rows } = await read<ReviewedArtistRow>(db.reader.rpc('reviewed_artists', { max_results: REVIEWED_LIMIT }));
		return { artists: reviewedArtists(rows), unavailable: false };
	} catch (cause) {
		logPart('most reviewed artists', cause);
		return { artists: [], unavailable: true };
	}
}

/**
 * The home's popular albums (S16c): the most listened saved albums nobody has reviewed yet.
 * Two reads: the reviewed albums, then enough of the top ones to leave six. Never throws.
 */
export async function popularAlbums(): Promise<{ albums: AlbumSummary[]; unavailable: boolean }> {
	try {
		const db = backendClients();
		if (!db) throw new Error('backend not configured');
		const rated = await read<{ mbid: string }>(db.reader.from('work_ratings').select('mbid').eq('kind', 'album').limit(1000));
		const top = await read<ItemRow>(
			items().select(COLUMNS).eq('kind', 'album')
				.order('listen_count', { ascending: false }).order('mbid').limit(popularReadSize(rated.rows.length))
		);
		const reviewed = new Set(rated.rows.map((r) => r.mbid));
		return { albums: pickPopularAlbums(top.rows.map(toAlbum), reviewed), unavailable: false };
	} catch (cause) {
		logPart('popular albums', cause);
		return { albums: [], unavailable: true };
	}
}

const albumById = (mbid: string) =>
	read<ItemRow>(items().select(COLUMNS).eq('kind', 'album').eq('mbid', mbid).limit(1));

const albumBySlug = (slug: string) =>
	read<ItemRow>(
		items().select(COLUMNS).eq('kind', 'album').eq('slug', slug)
			.order('listen_count', { ascending: false }).order('mbid').limit(1)
	);

/**
 * The album an address names: `<slug>-<mbid start>`, a full mbid, or a slug alone (the
 * most listened album with that slug). `redirect` is set when the address is not the
 * album's own form, e.g. a link whose slug was computed in the browser.
 */
async function resolveAlbum(param: string): Promise<{ album: AlbumSummary; redirect: string | null } | null> {
	const address = parseAlbumAddress(param);
	if (!address) return null;
	let row: ItemRow | undefined;
	if (address.mbid) {
		row = (await albumById(address.mbid)).rows[0];
	} else if (address.prefix) {
		const p = address.prefix;
		const { rows } = await read<ItemRow>(
			items().select(COLUMNS).eq('kind', 'album')
				.gte('mbid', `${p}-0000-0000-0000-000000000000`).lte('mbid', `${p}-ffff-ffff-ffff-ffffffffffff`)
				.order('listen_count', { ascending: false }).limit(20)
		);
		row = rows.find((r) => r.slug === address.slug) ?? rows[0];
		// A title that itself ends in eight hexadecimal characters.
		if (!row) row = (await albumBySlug(param.normalize('NFC'))).rows[0];
	} else {
		row = (await albumBySlug(address.slug)).rows[0];
		if (row) return { album: toAlbum(row), redirect: null };
	}
	// A reviewed album keeps its page after its catalog row expires (S20d).
	if (!row) row = await reviewedAlbum(address);
	if (!row) return null;
	const album = toAlbum(row);
	const own = decodeURIComponent(album.href.slice('/albums/'.length));
	return { album, redirect: own === param.normalize('NFC') ? null : album.href };
}

const WORK_COLUMNS = 'mbid,title,artist,artist_slug,slug,cover_url';
type WorkRow = Pick<ItemRow, 'mbid' | 'title' | 'artist' | 'artist_slug' | 'slug' | 'cover_url'>;
const fromWork = (row: WorkRow): ItemRow => ({ ...row, album: null, album_slug: null, listen_count: 0 });

/** A reviewed album (a `works` row) by the same address forms. */
async function reviewedAlbum(address: NonNullable<ReturnType<typeof parseAlbumAddress>>): Promise<ItemRow | undefined> {
	const works = () => clients().reader.from('works').select(WORK_COLUMNS).eq('kind', 'album');
	const p = address.prefix;
	const query = address.mbid
		? works().eq('mbid', address.mbid)
		: p
			? works().gte('mbid', `${p}-0000-0000-0000-000000000000`).lte('mbid', `${p}-ffff-ffff-ffff-ffffffffffff`)
			: works().eq('slug', address.slug);
	const { rows } = await read<WorkRow>(query.order('mbid').limit(20));
	const row = p ? (rows.find((r) => r.slug === address.slug) ?? rows[0]) : rows[0];
	return row ? fromWork(row) : undefined;
}

/** The album an address names, without its songs or tracks; `null` if unknown. */
export async function findAlbum(param: string): Promise<AlbumSummary | null> {
	return (await resolveAlbum(param))?.album ?? null;
}

/** An album with its saved songs and saved track list, or `null`. */
export async function getAlbum(param: string) {
	const found = await resolveAlbum(param);
	if (!found) return null;
	const { album } = found;
	if (found.redirect) return { album, redirect: found.redirect, songs: [], tracks: [] };
	const [songs, tracks] = await Promise.all([
		read<ItemRow>(
			items().select(COLUMNS).eq('kind', 'song').eq('artist_slug', album.artistSlug).eq('album_slug', album.slug)
				.order('listen_count', { ascending: false }).order('mbid').limit(50)
		),
		read<TrackRow>(
			clients().reader.from('album_tracks').select('*').eq('album_mbid', album.mbid)
				.order('disc').order('position').limit(1000)
		)
	]);
	return { album, redirect: null, songs: songs.rows.map(toSong), tracks: tracks.rows.map(toTrack) };
}

const loader = createTrackLoader({
	get: musicbrainzGet,
	async save(album, tracks) {
		const db = backendClients();
		if (!db) return;
		const rows = tracks.map((t) => ({
			disc: t.disc,
			position: t.position,
			mbid: t.mbid,
			title: t.title,
			artist: t.artist,
			length_ms: t.lengthMs ?? 0
		}));
		const { error: e } = await db.writer
			.rpc('save_album_tracks', { album, tracks: rows })
			.abortSignal(AbortSignal.timeout(10_000));
		if (e) {
			logPart('saving a track list', e);
			throw new Error(e.message);
		}
	}
});

/** Asks MusicBrainz for an album's track list and saves it (S17h). Never rejects. */
export function fetchTracks(albumMbid: string): Promise<TrackOutcome> {
	return loader.load(albumMbid);
}

/** The track list outcome this process already has for an album, if any. */
export function knownTracks(albumMbid: string): TrackOutcome | null {
	return loader.known(albumMbid);
}

export interface SongPage {
	mbid: string;
	title: string;
	artist: string;
	artistHref: string | null;
	album: string | null;
	albumHref: string | null;
	coverUrl: string | null;
	lengthMs: number | null;
}

/** A saved song: from the catalog, or else from a saved track list. `null` if unknown. */
export async function getSong(mbid: string): Promise<SongPage | null> {
	const [songs, tracks] = await Promise.all([
		read<ItemRow>(items().select(COLUMNS).eq('kind', 'song').eq('mbid', mbid).limit(1)),
		read<TrackRow>(clients().reader.from('album_tracks').select('*').eq('mbid', mbid).order('album_mbid').limit(20))
	]);
	const song = songs.rows[0];
	const found = tracks.rows.map((row) => ({ ...row, albumMbid: row.album_mbid }));
	if (!song && found.length === 0) return reviewedSong(mbid);

	let album: AlbumSummary | null = null;
	if (song?.album_slug && hasArtistPage(song.artist_slug)) {
		const { rows } = await read<ItemRow>(
			items().select(COLUMNS).eq('kind', 'album').eq('artist_slug', song.artist_slug).eq('slug', song.album_slug)
				.order('listen_count', { ascending: false }).order('mbid').limit(1)
		);
		album = rows[0] ? toAlbum(rows[0]) : null;
	}
	// Among the track lists that hold it, always the same album: a visible one first (S19d).
	let visible: (AlbumSummary & { listenCount: number })[] = album ? [{ ...album, listenCount: 0 }] : [];
	if (!album && found.length > 0) {
		const ids = [...new Set(found.map((t) => t.albumMbid))];
		const { rows } = await read<ItemRow>(items().select(COLUMNS).eq('kind', 'album').in('mbid', ids).limit(ids.length));
		visible = rows.map((row) => ({ ...toAlbum(row), listenCount: Number(row.listen_count) || 0 }));
	}
	const picked = pickSongAlbum(found, visible);
	if (!album) album = picked?.album ?? null;
	const track = picked?.track;

	if (song) {
		return {
			mbid,
			title: song.title,
			artist: song.artist,
			artistHref: hasArtistPage(song.artist_slug) ? artistPath(song.artist_slug) : null,
			album: song.album ?? album?.title ?? null,
			albumHref: album?.href ?? null,
			coverUrl: song.cover_url ?? album?.coverUrl ?? null,
			lengthMs: track?.length_ms ?? null
		};
	}
	if (!track) return null;
	// A track of a saved album: its artist page is the album's when the credit starts with it.
	const sameArtist = !!album && track.artist.toLowerCase().startsWith(album.artist.toLowerCase());
	return {
		mbid,
		title: track.title,
		artist: track.artist,
		artistHref: album && sameArtist && hasArtistPage(album.artistSlug) ? artistPath(album.artistSlug) : null,
		album: album?.title ?? null,
		albumHref: album?.href ?? null,
		coverUrl: album?.coverUrl ?? null,
		lengthMs: track.length_ms ?? null
	};
}

/** A reviewed song (a `works` row) whose catalog row expired (S20d); `null` if unknown. */
async function reviewedSong(mbid: string): Promise<SongPage | null> {
	const { rows } = await read<WorkRow>(
		clients().reader.from('works').select(WORK_COLUMNS).eq('kind', 'song').eq('mbid', mbid).limit(1)
	);
	const work = rows[0];
	if (!work) return null;
	return {
		mbid,
		title: work.title,
		artist: work.artist,
		artistHref: null,
		album: null,
		albumHref: null,
		coverUrl: work.cover_url ?? null,
		lengthMs: null
	};
}
