// Writes seeds/catalog.sql, the starting catalog (S15c): ListenBrainz's 1000 most listened
// albums and 1000 songs of all time, plus the best-known songs and albums of those albums'
// artists. The rows never expire (expires_at is null) and the file is safe to run again.
//
//   node scripts/build-catalog.ts [--artists 150]   # then:
//   aws amplifygen3 local backend seed --file seeds/catalog.sql
//
// Only public ListenBrainz statistics are read (MusicBrainz data is CC0). The script sends
// the project's User-Agent and waits whenever X-RateLimit-Remaining runs out.
// Set CATALOG_CACHE_DIR to a scratch directory to keep the answers between runs.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const USER_AGENT = 'SongReview/0.1 (https://github.com/Stiware/SongsReview)';
const API = 'https://api.listenbrainz.org/1/';
const MUSICBRAINZ = 'https://musicbrainz.org/ws/2/';
const STUDIO_ALBUMS_PER_ARTIST = 2;
const ALBUM_LOOKUPS_PER_ARTIST = 4;
const OUTPUT = new URL('../seeds/catalog.sql', import.meta.url);
const SITEWIDE_TOTAL = 1000;
const PAGE = 100;
const SONGS_PER_ARTIST = 15;
const ALBUMS_PER_ARTIST = 6;
const BATCH = 500;
/** How many of the albums' artists are looked up, in popularity order (`--artists N`). */
const ARTIST_LIMIT = (() => {
	const at = process.argv.indexOf('--artists');
	const value = at > 0 ? Number(process.argv[at + 1]) : 150;
	if (!Number.isInteger(value) || value < 0) throw new Error('--artists takes a whole number');
	return value;
})();
/** Always looked up, whatever the limit (S15d): Michael Jackson, The Beatles, The Weeknd. */
const REQUIRED_ARTISTS = [
	'f27ec8db-af05-4f36-916e-3d57f91ecf5e',
	'b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d',
	'c8b03190-306c-4120-bb0b-6f2ebfc06ea9'
];
const CACHE = process.env.CATALOG_CACHE_DIR;

type Raw = Record<string, any>;

interface Row {
	kind: 'song' | 'album';
	mbid: string;
	title: string;
	artist: string;
	album: string | null;
	coverUrl: string | null;
	listenCount: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let requests = 0;

/** ListenBrainz now asks for a user token on some uncached answers; we have none. */
class Denied extends Error {}

/** ListenBrainz GET (or POST with a body) with the User-Agent, waiting on the rate limit
 * headers and retrying 429, 5xx and the occasional HTML page served with 200. */
async function lb(path: string, body?: unknown): Promise<unknown> {
	const file =
		CACHE && join(CACHE, createHash('sha1').update(path + JSON.stringify(body ?? null)).digest('hex') + '.json');
	if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
	for (let attempt = 1; ; attempt++) {
		requests++;
		let res: Response;
		try {
			res = await fetch(API + path, {
				method: body === undefined ? 'GET' : 'POST',
				headers: { 'user-agent': USER_AGENT, accept: 'application/json', 'content-type': 'application/json' },
				body: body === undefined ? undefined : JSON.stringify(body),
				signal: AbortSignal.timeout(60_000)
			});
		} catch (error) {
			// Network failure or timeout: wait and try again.
			if (attempt >= 6) throw error;
			await sleep(attempt * 5000);
			continue;
		}
		const remaining = Number(res.headers.get('x-ratelimit-remaining') ?? '1');
		const resetIn = Number(res.headers.get('x-ratelimit-reset-in') ?? '1');
		if (remaining <= 1) await sleep((resetIn + 1) * 1000);
		if (res.status === 200) {
			let parsed: unknown;
			try {
				parsed = JSON.parse(await res.text());
			} catch {
				if (attempt < 6) {
					await sleep(attempt * 2000);
					continue;
				}
				throw new Error(`${path}: not JSON`);
			}
			if (file) writeFileSync(file, JSON.stringify(parsed));
			return parsed;
		}
		await res.body?.cancel();
		if (res.status === 401) throw new Denied(path);
		if (res.status === 204 || res.status === 404) return null;
		if ((res.status === 429 || res.status >= 500) && attempt < 6) {
			await sleep(Math.max(resetIn, attempt) * 1000 + 500);
			continue;
		}
		throw new Error(`${path}: HTTP ${res.status}`);
	}
}

const get = (path: string) => lb(path);

let mbLast = 0;
let mbRequests = 0;

/** MusicBrainz GET, at most one request per second, 503 retried. */
async function mb(path: string): Promise<Raw | null> {
	const file = CACHE && join(CACHE, 'mb-' + createHash('sha1').update(path).digest('hex') + '.json');
	if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
	for (let attempt = 1; ; attempt++) {
		const wait = mbLast + 1100 - Date.now();
		if (wait > 0) await sleep(wait);
		mbLast = Date.now();
		mbRequests++;
		let res: Response;
		try {
			res = await fetch(MUSICBRAINZ + path, {
				headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
				signal: AbortSignal.timeout(60_000)
			});
		} catch (error) {
			if (attempt >= 6) throw error;
			await sleep(attempt * 5000);
			continue;
		}
		if (res.status === 200) {
			const parsed = (await res.json()) as Raw;
			if (file) writeFileSync(file, JSON.stringify(parsed));
			return parsed;
		}
		await res.body?.cancel();
		if (res.status === 404) return null;
		if ((res.status === 503 || res.status >= 500) && attempt < 6) {
			await sleep(attempt * 2000);
			continue;
		}
		throw new Error(`MusicBrainz ${path}: HTTP ${res.status}`);
	}
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isMbid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

function cover(release: unknown, caaId: unknown): string | null {
	if (!isMbid(release) || (typeof caaId !== 'number' && typeof caaId !== 'string')) return null;
	if (!/^\d+$/.test(String(caaId))) return null;
	return `https://coverartarchive.org/release/${release}/${caaId}-250.jpg`;
}

/** Same title and artist, ignoring case and typographic quotes. */
function key(title: string, artist: string): string {
	const norm = (s: string) => s.normalize('NFKC').replace(/[’‘ʼ`´]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
	return `${norm(title)}\u0000${norm(artist)}`;
}

/** A song candidate plus the release it was heard on, to choose its album. */
interface SongCandidate {
	row: Row;
	artistIds: string[];
	release: string;
	cover: string | null;
}

/** An artist's release group, for choosing a song's studio album. */
interface Group {
	name: string;
	type: string;
	date: string;
	cover: string | null;
}

async function sitewide(entity: 'release-groups' | 'recordings'): Promise<Raw[]> {
	const out: Raw[] = [];
	for (let offset = 0; offset < SITEWIDE_TOTAL; offset += PAGE) {
		const body = (await get(`stats/sitewide/${entity}?count=${PAGE}&offset=${offset}&range=all_time`)) as Raw | null;
		const list = body?.payload?.[entity === 'recordings' ? 'recordings' : 'release_groups'];
		if (!Array.isArray(list) || list.length === 0) break;
		out.push(...list);
	}
	return out;
}

function albumFromSitewide(r: Raw): Row | null {
	if (!isMbid(r.release_group_mbid) || !str(r.release_group_name)) return null;
	return {
		kind: 'album',
		mbid: r.release_group_mbid,
		title: str(r.release_group_name),
		artist: str(r.artist_name),
		album: null,
		coverUrl: cover(r.caa_release_mbid, r.caa_id) ?? `https://coverartarchive.org/release-group/${r.release_group_mbid}/front-250`,
		listenCount: num(r.listen_count)
	};
}

function songCandidate(r: Raw, listenCount: unknown): SongCandidate | null {
	const title = str(r.track_name) || str(r.recording_name);
	if (!isMbid(r.recording_mbid) || !title) return null;
	return {
		row: {
			kind: 'song',
			mbid: r.recording_mbid,
			title,
			artist: str(r.artist_name),
			album: str(r.release_name) || null,
			coverUrl: cover(r.caa_release_mbid, r.caa_id),
			listenCount: num(listenCount)
		},
		artistIds: Array.isArray(r.artist_mbids) ? r.artist_mbids.filter(isMbid) : [],
		release: str(r.release_name),
		cover: cover(r.caa_release_mbid, r.caa_id)
	};
}

/**
 * Merges candidates with the same title and artist into the most listened one. Its album is
 * the earliest of the artist's studio albums (L18: type Album) among the releases the
 * merged recordings were heard on, when the artist's albums are known; otherwise the most
 * listened recording's own release.
 */
function mergeSongs(candidates: SongCandidate[], groups: Map<string, Group[]>): Row[] {
	const byKey = new Map<string, SongCandidate[]>();
	for (const c of candidates) {
		const k = key(c.row.title, c.row.artist);
		byKey.set(k, [...(byKey.get(k) ?? []), c]);
	}
	const rows: Row[] = [];
	for (const list of byKey.values()) {
		list.sort((a, b) => b.row.listenCount - a.row.listenCount);
		const best = list[0];
		const known = best.artistIds.flatMap((id) => groups.get(id) ?? []);
		const heardOn = new Set(list.map((c) => c.release.toLowerCase()).filter(Boolean));
		const studio = known
			.filter((g) => g.type === 'Album' && heardOn.has(g.name.toLowerCase()))
			.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))[0];
		const row = { ...best.row };
		if (studio) {
			row.album = studio.name;
			row.coverUrl = studio.cover ?? list.find((c) => c.release.toLowerCase() === studio.name.toLowerCase())?.cover ?? row.coverUrl;
		}
		rows.push(row);
	}
	return rows;
}

/** One row per MBID and per title and artist, most listened first. */
function dedupe(rows: Row[]): Row[] {
	const sorted = [...rows].sort((a, b) => b.listenCount - a.listenCount);
	const ids = new Set<string>();
	const keys = new Set<string>();
	return sorted.filter((r) => {
		const k = key(r.title, r.artist);
		if (!r.artist || ids.has(r.mbid) || keys.has(k)) return false;
		ids.add(r.mbid);
		keys.add(k);
		return true;
	});
}

/** A SQL string literal (standard_conforming_strings is on): quotes doubled, no NUL. */
function lit(value: string | null): string {
	if (value === null) return 'null';
	const clean = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, 500);
	return `'${clean.replaceAll("'", "''")}'`;
}

function toSql(rows: Row[], counts: Record<string, number>): string {
	const header = [
		'-- Starting catalog (S15c), generated by scripts/build-catalog.ts on ' + new Date().toISOString().slice(0, 10) + '.',
		'-- Do not edit by hand: run `node scripts/build-catalog.ts` again.',
		`-- ${counts.songs} songs and ${counts.albums} albums from ListenBrainz statistics (MusicBrainz data, CC0).`,
		'-- Safe to run again: rows are matched by (kind, mbid) and never expire.',
		''
	];
	const parts: string[] = [];
	for (let i = 0; i < rows.length; i += BATCH) {
		const values = rows
			.slice(i, i + BATCH)
			.map(
				(r) =>
					`(${lit(r.kind)}, ${lit(r.mbid)}, ${lit(r.title)}, ${lit(r.artist)}, ${lit(r.album)}, ${lit(r.coverUrl)}, ${r.listenCount}, null)`
			)
			.join(',\n');
		parts.push(
			'insert into public.catalog_items (kind, mbid, title, artist, album, cover_url, listen_count, expires_at) values\n' +
				values +
				'\non conflict (kind, mbid) do update set title = excluded.title, artist = excluded.artist, ' +
				'album = excluded.album, cover_url = excluded.cover_url, listen_count = excluded.listen_count, expires_at = null;\n'
		);
	}
	return header.join('\n') + parts.join('\n');
}

interface ArtistAlbum {
	row: Row;
	release: string | null;
	date: string;
}

/** Up to 100 of an artist's albums (type Album), most listened first, plus every release group seen. */
async function artistAlbums(artist: string): Promise<{ albums: ArtistAlbum[]; known: Group[] }> {
	const known: Group[] = [];
	const albums: ArtistAlbum[] = [];
	let rgs: Raw[] | null = null;
	try {
		rgs = (await get(`popularity/top-release-groups-for-artist/${artist}`)) as Raw[] | null;
	} catch (error) {
		if (!(error instanceof Denied)) throw error;
	}
	if (rgs !== null) {
		for (const g of Array.isArray(rgs) ? rgs : []) {
			const rg = g.release_group ?? {};
			const c = cover(rg.caa_release_mbid, rg.caa_id);
			known.push({ name: str(rg.name), type: str(rg.type), date: str(rg.date), cover: c });
			if (str(rg.type) !== 'Album' || !isMbid(g.release_group_mbid) || !str(rg.name)) continue;
			albums.push({
				row: {
					kind: 'album',
					mbid: g.release_group_mbid,
					title: str(rg.name),
					artist: str(g.artist?.name),
					album: null,
					coverUrl: c ?? `https://coverartarchive.org/release-group/${g.release_group_mbid}/front-250`,
					listenCount: num(g.total_listen_count)
				},
				release: isMbid(rg.caa_release_mbid) ? rg.caa_release_mbid : null,
				date: str(rg.date)
			});
		}
		return { albums, known };
	}
	// Denied: the artist's albums from MusicBrainz, ranked with ListenBrainz's public counts.
	const body = await mb(`release-group?artist=${artist}&type=album&limit=100&fmt=json`);
	for (const rg of Array.isArray(body?.['release-groups']) ? body['release-groups'] : []) {
		if (!isMbid(rg.id) || !str(rg.title)) continue;
		const studio = (rg['secondary-types'] ?? []).every((t: string) => t === 'Soundtrack');
		const date = str(rg['first-release-date']);
		known.push({ name: str(rg.title), type: studio ? 'Album' : 'Other', date, cover: null });
		if (!studio) continue;
		albums.push({
			row: {
				kind: 'album',
				mbid: rg.id,
				title: str(rg.title),
				artist: credit(rg['artist-credit']),
				album: null,
				coverUrl: `https://coverartarchive.org/release-group/${rg.id}/front-250`,
				listenCount: 0
			},
			release: null,
			date
		});
	}
	const counts = await listenCounts('release_group', albums.map((a) => a.row.mbid));
	for (const a of albums) a.row.listenCount = counts.get(a.row.mbid) ?? 0;
	albums.sort((a, b) => b.row.listenCount - a.row.listenCount);
	return { albums, known };
}

function credit(credits: unknown): string {
	return (Array.isArray(credits) ? credits : [])
		.map((c: Raw) => str(c?.name) + (typeof c?.joinphrase === 'string' ? c.joinphrase : ''))
		.join('')
		.trim();
}

/** Total listen counts by MBID from ListenBrainz's public popularity lookup. */
async function listenCounts(kind: 'recording' | 'release_group', ids: string[]): Promise<Map<string, number>> {
	const counts = new Map<string, number>();
	for (let i = 0; i < ids.length; i += 100) {
		const chunk = ids.slice(i, i + 100);
		const body = await lb(`popularity/${kind.replace('_', '-')}`, { [`${kind}_mbids`]: chunk });
		for (const row of Array.isArray(body) ? body : []) {
			const id = row?.[`${kind}_mbid`];
			if (isMbid(id)) counts.set(id, num(row.total_listen_count));
		}
	}
	return counts;
}

/**
 * When the artist's top recordings are denied: the tracks of the artist's most listened
 * studio albums (no secondary type but Soundtrack, as L18), ranked by listen counts.
 */
async function songsFromAlbums(artist: string, albums: ArtistAlbum[]): Promise<SongCandidate[]> {
	const tracks: { id: string; title: string; artist: string; album: string; cover: string | null }[] = [];
	let studio = 0;
	for (const a of albums.slice(0, ALBUM_LOOKUPS_PER_ARTIST)) {
		if (studio >= STUDIO_ALBUMS_PER_ARTIST) break;
		const inc = 'inc=recordings+artist-credits+release-groups&fmt=json';
		const release = a.release
			? await mb(`release/${a.release}?${inc}`)
			: ((await mb(`release?release-group=${a.row.mbid}&status=official&limit=1&${inc}`))?.releases?.[0] ?? null);
		const rg = release?.['release-group'] ?? {};
		const isStudio = rg['primary-type'] === 'Album' && (rg['secondary-types'] ?? []).every((t: string) => t === 'Soundtrack');
		if (!release || !isStudio) continue;
		studio++;
		for (const medium of Array.isArray(release.media) ? release.media : []) {
			for (const track of Array.isArray(medium.tracks) ? medium.tracks : []) {
				const rec = track.recording ?? {};
				const credits = Array.isArray(rec['artist-credit']) ? rec['artist-credit'] : [];
				if (!isMbid(rec.id) || !credits.some((c: Raw) => c?.artist?.id === artist)) continue;
				tracks.push({ id: rec.id, title: str(rec.title), artist: credit(credits), album: a.row.title, cover: a.row.coverUrl });
			}
		}
	}
	const counts = await listenCounts('recording', tracks.map((t) => t.id));
	return tracks
		.filter((t) => t.title)
		.map((t) => ({
			row: {
				kind: 'song' as const,
				mbid: t.id,
				title: t.title,
				artist: t.artist,
				album: t.album,
				coverUrl: t.cover,
				listenCount: counts.get(t.id) ?? 0
			},
			artistIds: [artist],
			release: t.album,
			cover: t.cover
		}));
}

async function main() {
	if (CACHE) mkdirSync(CACHE, { recursive: true });
	const started = Date.now();

	const topAlbums = await sitewide('release-groups');
	const topSongs = await sitewide('recordings');
	console.log(`sitewide: ${topAlbums.length} albums, ${topSongs.length} songs`);

	const allArtists = [...new Set(topAlbums.flatMap((r) => (Array.isArray(r.artist_mbids) ? r.artist_mbids : [])))].filter(isMbid);
	const artists = [...new Set([...REQUIRED_ARTISTS, ...allArtists.slice(0, ARTIST_LIMIT)])];
	console.log(`artists of those albums: ${allArtists.length}; looking up ${artists.length}`);

	const albums: Row[] = topAlbums.map(albumFromSitewide).filter((r): r is Row => r !== null);
	const songs: SongCandidate[] = topSongs.map((r) => songCandidate(r, r.listen_count)).filter((c): c is SongCandidate => c !== null);
	const groups = new Map<string, Group[]>();

	let fallbacks = 0;
	const failed: string[] = [];
	for (const [i, artist] of artists.entries()) {
		try {
			await addArtist(artist);
		} catch (error) {
			// One artist failing does not lose the rest: the file is written with what we have.
			failed.push(artist);
			console.log(`  artist ${artist} failed: ${(error as Error).message}`);
		}
		console.log(
			`  ${i + 1}/${artists.length} artists, ${requests} ListenBrainz and ${mbRequests} MusicBrainz requests, ${fallbacks} from album tracks`
		);
	}
	if (failed.length) console.log(`${failed.length} artists failed: ${failed.join(' ')}`);

	async function addArtist(artist: string) {
		const ranked = await artistAlbums(artist);
		groups.set(artist, ranked.known);
		albums.push(...dedupe(ranked.albums.map((a) => a.row)).slice(0, ALBUMS_PER_ARTIST));

		let candidates: SongCandidate[];
		try {
			const recs = (await get(`popularity/top-recordings-for-artist/${artist}`)) as Raw[] | null;
			candidates = (Array.isArray(recs) ? recs : [])
				.map((r) => songCandidate(r, r.total_listen_count))
				.filter((c): c is SongCandidate => c !== null);
		} catch (error) {
			if (!(error instanceof Denied)) throw error;
			fallbacks++;
			candidates = await songsFromAlbums(artist, ranked.albums);
		}
		// The artist's most listened works, each with all of its recordings for the album choice.
		const top = new Set(dedupe(mergeSongs(candidates, groups)).slice(0, SONGS_PER_ARTIST).map((r) => key(r.title, r.artist)));
		songs.push(...candidates.filter((c) => top.has(key(c.row.title, c.row.artist))));
	}

	const songRows = dedupe(mergeSongs(songs, groups));
	const albumRows = dedupe(albums);
	const sql = toSql([...albumRows, ...songRows], { songs: songRows.length, albums: albumRows.length });
	mkdirSync(new URL('.', OUTPUT), { recursive: true });
	writeFileSync(OUTPUT, sql);
	console.log(
		`wrote seeds/catalog.sql: ${songRows.length} songs, ${albumRows.length} albums, ` +
			`${(Buffer.byteLength(sql) / 1024 / 1024).toFixed(2)} MB, ${requests} + ${mbRequests} requests, ${fallbacks} artists from album tracks, ${Math.round((Date.now() - started) / 1000)} s`
	);
}

await main();
