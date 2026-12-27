// Music search through MusicBrainz, ranked by ListenBrainz listen counts (S12a-S12c).
// Server side only. No `$lib`/`$app` imports, so plain `node --test` can load this file;
// fetch, clock and sleep are injectable for the same reason.
// MusicBrainz core data is CC0 (L16), so keeping results in memory is allowed.

export type SearchKind = 'song' | 'album';

export interface SearchItem {
	/** Recording MBID for songs, release-group MBID for albums. */
	mbid: string;
	kind: SearchKind;
	title: string;
	artist: string;
	/** Album title for songs, `null` for albums or songs without a release. */
	album: string | null;
	/** Cover Art Archive URL (it may answer 404), `null` when there is no release. */
	coverUrl: string | null;
}

export type SearchOutcome =
	| { ok: true; status: 200; items: SearchItem[] }
	| { ok: false; status: 400 | 502 | 503; message: string };

export interface CatalogDeps {
	fetch?: typeof globalThis.fetch;
	now?: () => number;
	sleep?: (ms: number) => Promise<void>;
	/** Total time for one MusicBrainz request, queue and retries included. */
	budgetMs?: number;
	cacheMax?: number;
	/**
	 * Called with every fresh MusicBrainz answer (not with cache hits) and each item's
	 * ListenBrainz listen count (0 when ListenBrainz has none). Not called when ListenBrainz
	 * failed, so nothing is saved with made-up zero listens (S19e). Errors it throws are ignored.
	 * The answer waits for it: a deployed server may stop as soon as it has answered.
	 */
	onResults?: (kind: SearchKind, results: { item: SearchItem; listenCount: number }[]) => void | Promise<void>;
}

export const USER_AGENT = 'SongReview/0.1 (https://github.com/Stiware/SongsReview)';
export const QUERY_MAX_LENGTH = 100;
export const MIN_INTERVAL_MS = 1000;
export const BUDGET_MS = 10_000;
export const CACHE_TTL_MS = 10 * 60_000;
export const CACHE_MAX_ENTRIES = 200;
export const RESULT_LIMIT = 25;
const LISTENBRAINZ_TIMEOUT_MS = 4000;

const MUSICBRAINZ = 'https://musicbrainz.org/ws/2/';
const LISTENBRAINZ = 'https://api.listenbrainz.org/1/popularity/';
const COVER_ART = 'https://coverartarchive.org/release-group/';

export const MESSAGES = {
	query: `La búsqueda debe tener entre 1 y ${QUERY_MAX_LENGTH} caracteres.`,
	kind: 'El tipo debe ser "song" o "album".',
	busy: 'MusicBrainz está ocupado. Inténtalo de nuevo en unos segundos.',
	upstream: 'El servicio de búsqueda de música falló. Inténtalo de nuevo más tarde.'
} as const;

const BUSY = { ok: false, status: 503, message: MESSAGES.busy } as const;
const UPSTREAM = { ok: false, status: 502, message: MESSAGES.upstream } as const;

export function isSearchKind(kind: unknown): kind is SearchKind {
	return kind === 'song' || kind === 'album';
}

/** Trimmed query with 1 to 100 characters, otherwise `null`. */
export function normalizeQuery(q: unknown): string | null {
	if (typeof q !== 'string') return null;
	const trimmed = q.trim();
	const length = Array.from(trimmed).length;
	return length >= 1 && length <= QUERY_MAX_LENGTH ? trimmed : null;
}

/** Backslash before every Lucene special character. */
export function escapeLucene(text: string): string {
	return text.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, '\\$&');
}

/**
 * Every word must match the title or the artist. Words are lower-cased so AND/OR/NOT
 * are plain words; words without letters or digits are skipped unless nothing is left.
 */
export function buildQuery(query: string, kind: SearchKind): string {
	const field = kind === 'song' ? 'recording' : 'releasegroup';
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const meaningful = words.filter((w) => /[\p{L}\p{N}]/u.test(w));
	const terms = meaningful.length > 0 ? meaningful : [words.join(' ')];
	const clauses = terms.map((w) => {
		const e = escapeLucene(w);
		return `(${field}:(${e}) OR artist:(${e}))`;
	});
	clauses.push(kind === 'song' ? 'NOT video:true' : 'primarytype:album');
	return clauses.join(' AND ');
}

type Raw = Record<string, unknown>;

function isObject(value: unknown): value is Raw {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

function list(value: unknown): unknown[] {
	return Array.isArray(value) ? value : [];
}

function artistName(credits: unknown): string {
	return list(credits)
		.filter(isObject)
		.map((c) => text(c.name) + text(c.joinphrase))
		.join('')
		.trim();
}

export function coverUrl(releaseGroupId: string, size: 250 | 500 = 250): string {
	return `${COVER_ART}${releaseGroupId}/front-${size}`;
}

const VARIOUS_ARTISTS = '89ad4ac3-39f7-470e-963a-56509c546377';

function artistIds(credits: unknown): string[] {
	return list(credits)
		.filter(isObject)
		.map((c) => (isObject(c.artist) ? text(c.artist.id) : ''))
		.filter(Boolean);
}

/** A search result plus what is needed to choose its album once duplicates are merged. */
interface Candidate {
	item: SearchItem;
	releases: Raw[];
	artists: string[];
}

/**
 * Official releases by the recording's own artist (a release without its own credit has
 * the recording's), never Various Artists. The earliest studio album (primary type Album,
 * no secondary types except Soundtrack, as Help! or Purple Rain) wins; otherwise the
 * earliest official release; bootlegs never.
 */
function pickRelease(releases: Raw[], artists: string[]): Raw | null {
	const group = (r: Raw) => (isObject(r['release-group']) ? r['release-group'] : {});
	const rightArtist = (r: Raw) => {
		if (!Array.isArray(r['artist-credit'])) return true;
		const ids = artistIds(r['artist-credit']);
		return !ids.includes(VARIOUS_ARTISTS) && ids.some((id) => artists.includes(id));
	};
	const date = (r: Raw) => text(r.date) || '9999';
	const official = releases
		.filter((r) => r.status === 'Official' && rightArtist(r))
		.sort((a, b) => (date(a) < date(b) ? -1 : date(a) > date(b) ? 1 : 0));
	const studio = official.find(
		(r) =>
			group(r)['primary-type'] === 'Album' &&
			list(group(r)['secondary-types']).every((t) => t === 'Soundtrack')
	);
	return studio ?? official[0] ?? null;
}

function toCandidate(raw: unknown, kind: SearchKind): Candidate | null {
	if (!isObject(raw) || typeof raw.id !== 'string' || raw.id === '') return null;
	const item: SearchItem = {
		mbid: raw.id,
		kind,
		title: text(raw.title),
		artist: artistName(raw['artist-credit']),
		album: null,
		coverUrl: kind === 'album' ? coverUrl(raw.id) : null
	};
	return { item, releases: list(raw.releases).filter(isObject), artists: artistIds(raw['artist-credit']) };
}

export function mergeKey(item: SearchItem): string {
	return `${item.title.trim().toLowerCase()}\u0000${item.artist.trim().toLowerCase()}`;
}

/**
 * Keeps the first (most listened) item of each title and artist pair. A song's album and
 * cover are chosen from the releases of every merged recording.
 */
function merge(candidates: Candidate[]): SearchItem[] {
	const groups = new Map<string, Candidate[]>();
	for (const c of candidates) {
		const key = mergeKey(c.item);
		const g = groups.get(key);
		if (g) g.push(c);
		else groups.set(key, [c]);
	}
	return [...groups.values()].map((g) => {
		const first = g[0].item;
		if (first.kind === 'album') return first;
		const release = pickRelease(
			g.flatMap((c) => c.releases),
			[...new Set(g.flatMap((c) => c.artists))]
		);
		const rg = release && isObject(release['release-group']) ? text(release['release-group'].id) : '';
		return {
			...first,
			album: release ? text(release.title) || null : null,
			coverUrl: rg ? coverUrl(rg) : null
		};
	});
}

/** Retry-After in milliseconds: seconds or an HTTP date; one second when missing. */
function retryAfterMs(header: string | null, now: number): number {
	if (header === null || header.trim() === '') return 1000;
	const seconds = Number(header);
	if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
	const date = Date.parse(header);
	return Number.isNaN(date) ? 1000 : Math.max(0, date - now);
}

export function createCatalog(deps: CatalogDeps = {}) {
	const fetch = deps.fetch ?? globalThis.fetch;
	const now = deps.now ?? Date.now;
	const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
	const budgetMs = deps.budgetMs ?? BUDGET_MS;
	const cacheMax = deps.cacheMax ?? CACHE_MAX_ENTRIES;

	const cache = new Map<string, { at: number; items: SearchItem[] }>();
	let queue: Promise<void> = Promise.resolve();
	let lastStart = -Infinity;

	/** Waits for this process's next MusicBrainz slot; `false` if it falls past the deadline. */
	function slot(deadline: number): Promise<boolean> {
		const turn = queue.then(async () => {
			const wait = lastStart + MIN_INTERVAL_MS - now();
			if (now() + Math.max(wait, 0) > deadline) return false;
			if (wait > 0) await sleep(wait);
			lastStart = now();
			return true;
		});
		queue = turn.then(
			() => undefined,
			() => undefined
		);
		return turn;
	}

	function musicbrainz(kind: SearchKind, query: string) {
		return get(kind === 'song' ? 'recording' : 'release-group', { query: buildQuery(query, kind), limit: '100' });
	}

	/**
	 * Any MusicBrainz web service GET (`path` relative to /ws/2/, JSON) through this
	 * catalog's queue: same User-Agent, one request per second, 503 retries and budget.
	 */
	async function get(
		path: string,
		params: Record<string, string> = {}
	): Promise<{ ok: true; body: Raw } | typeof BUSY | typeof UPSTREAM> {
		const url = new URL(path, MUSICBRAINZ);
		// Only the MusicBrainz web service: a path such as `//host/` or `../` is refused.
		if (url.origin !== new URL(MUSICBRAINZ).origin || !url.pathname.startsWith('/ws/2/')) return UPSTREAM;
		for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
		url.searchParams.set('fmt', 'json');
		const deadline = now() + budgetMs;
		for (;;) {
			if (!(await slot(deadline))) return BUSY;
			const controller = new AbortController();
			const timer = setTimeout(() => controller.abort(), Math.max(deadline - now(), 0));
			let res: Response;
			try {
				res = await fetch(url, {
					signal: controller.signal,
					headers: { 'user-agent': USER_AGENT, accept: 'application/json' }
				});
				if (res.status === 503) {
					const wait = retryAfterMs(res.headers.get('retry-after'), now());
					await res.body?.cancel();
					if (now() + wait > deadline) return BUSY;
					await sleep(wait);
					continue;
				}
				if (res.status !== 200) return UPSTREAM;
				const body: unknown = await res.json();
				return isObject(body) ? { ok: true, body } : UPSTREAM;
			} catch {
				return controller.signal.aborted ? BUSY : UPSTREAM;
			} finally {
				clearTimeout(timer);
			}
		}
	}

	/** Listen counts by MBID, or `null` when ListenBrainz fails. */
	async function listenCounts(kind: SearchKind, ids: string[]): Promise<Map<string, number> | null> {
		const name = kind === 'song' ? 'recording' : 'release_group';
		try {
			const res = await fetch(`${LISTENBRAINZ}${name.replace('_', '-')}`, {
				method: 'POST',
				signal: AbortSignal.timeout(LISTENBRAINZ_TIMEOUT_MS),
				headers: { 'user-agent': USER_AGENT, 'content-type': 'application/json' },
				body: JSON.stringify({ [`${name}_mbids`]: ids })
			});
			if (res.status !== 200) return null;
			const body: unknown = await res.json();
			if (!Array.isArray(body)) return null;
			const counts = new Map<string, number>();
			for (const row of body.filter(isObject)) {
				const id = row[`${name}_mbid`];
				const count = row.total_listen_count;
				if (typeof id === 'string') counts.set(id, typeof count === 'number' ? count : 0);
			}
			return counts;
		} catch {
			return null;
		}
	}

	async function search(q: unknown, kind: unknown): Promise<SearchOutcome> {
		const query = normalizeQuery(q);
		if (query === null) return { ok: false, status: 400, message: MESSAGES.query };
		if (!isSearchKind(kind)) return { ok: false, status: 400, message: MESSAGES.kind };

		const key = `${kind}:${query.toLowerCase().split(/\s+/).join(' ')}`;
		const hit = cache.get(key);
		if (hit && now() - hit.at < CACHE_TTL_MS) return { ok: true, status: 200, items: hit.items };
		cache.delete(key);

		const answer = await musicbrainz(kind, query);
		if (!answer.ok) return answer;
		const rawList = answer.body[kind === 'song' ? 'recordings' : 'release-groups'];
		if (!Array.isArray(rawList)) return UPSTREAM;
		let candidates = rawList
			.map((raw) => toCandidate(raw, kind))
			.filter((c): c is Candidate => c !== null);

		let ranked = true;
		let counts: Map<string, number> | null = null;
		if (candidates.length > 0) {
			counts = await listenCounts(
				kind,
				candidates.map((c) => c.item.mbid)
			);
			const count = (c: Candidate) => counts?.get(c.item.mbid) ?? 0;
			if (counts) candidates = [...candidates].sort((a, b) => count(b) - count(a));
			else ranked = false;
		}
		const items = merge(candidates).slice(0, RESULT_LIMIT);
		if (deps.onResults && counts && items.length > 0) {
			try {
				await deps.onResults(
					kind,
					items.map((item) => ({ item, listenCount: counts?.get(item.mbid) ?? 0 }))
				);
			} catch {
				// Saving results never breaks the answer (S15b).
			}
		}

		// An unranked answer is not cached, so the next search can rank it.
		if (ranked) {
			cache.set(key, { at: now(), items });
			while (cache.size > cacheMax) cache.delete(cache.keys().next().value as string);
		}
		return { ok: true, status: 200, items };
	}

	return { search, get };
}

// The process-wide instance (one queue, one cache) lives in `catalog.ts`, behind the
// database-first search of `search.ts`.
