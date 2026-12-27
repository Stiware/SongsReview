// Database-first music search (S14). Our database (reviewed works and the saved catalog)
// answers first; MusicBrainz is asked only when it has nothing of that kind, when the
// visitor asks for more (`more=1`), or when the database fails or is slow (S14c).
// `saved=1` searches our database alone and never MusicBrainz (results while typing).
// Fresh MusicBrainz results are saved in the background (S15b).
// No `$lib`/`$app` imports, so plain `node --test` can load this file; the store is injected.

import {
	MESSAGES,
	RESULT_LIMIT,
	createCatalog,
	isSearchKind,
	mergeKey,
	normalizeQuery,
	type CatalogDeps,
	type SearchItem,
	type SearchKind
} from './musicbrainz.ts';

export const DB_TIMEOUT_MS = 3000;
export const SAVED_UNAVAILABLE = 'Los resultados guardados no están disponibles en este momento. Inténtalo de nuevo en unos segundos.';
export const LIMITED = 'Has hecho muchas búsquedas seguidas en MusicBrainz. Espera un minuto y vuelve a intentarlo.';

/** A search item with its reviews: 0 and `null` when it has none. */
export interface SearchResult extends SearchItem {
	reviewCount: number;
	/** Average rating from 1 to 5, `null` without reviews. */
	averageRating: number | null;
}

export interface SavedItem extends SearchItem {
	listenCount: number;
}

export interface SearchStore {
	/** Matches of one kind, best first. Rejects on any database failure. */
	find(query: string, kind: SearchKind, limit: number, signal: AbortSignal): Promise<SearchResult[]>;
	/** Saves MusicBrainz results for 30 days. */
	save(kind: SearchKind, items: SavedItem[]): Promise<void>;
}

export interface SearchDeps extends Omit<CatalogDeps, 'onResults'> {
	/** `null` when the database is not configured: search goes straight to MusicBrainz. */
	store: SearchStore | null;
	dbTimeoutMs?: number;
	/** Longest an answer waits for its results to be saved. */
	saveWaitMs?: number;
	/** Told why a save failed or did not end in time. */
	report?: (cause: unknown) => void;
}

export const SAVE_WAIT_MS = 2000;

export interface SearchOptions {
	/** Also run the full MusicBrainz search and add what is missing (S14b). */
	more?: boolean;
	/** Our database only, never MusicBrainz; wins over `more`. Failures answer 503. */
	saved?: boolean;
	/** Most items taken from each source; at most 25. */
	limit?: number;
	/** Asked right before MusicBrainz: whether this visitor may start one more lookup (S24). */
	allow?: () => boolean | Promise<boolean>;
}

export type MusicSearchOutcome =
	| {
			ok: true;
			status: 200;
			items: SearchResult[];
			source: 'database' | 'musicbrainz';
			/** Why MusicBrainz added nothing: the items are only the saved ones. */
			warning?: string;
	  }
	| { ok: false; status: 400 | 429 | 502 | 503; message: string };

/** Keeps the first item of each MBID and of each title and artist pair. */
function unique<T extends SearchItem>(items: T[]): T[] {
	const ids = new Set<string>();
	const keys = new Set<string>();
	return items.filter((item) => {
		const key = mergeKey(item);
		if (ids.has(item.mbid) || keys.has(key)) return false;
		ids.add(item.mbid);
		keys.add(key);
		return true;
	});
}

const unreviewed = (item: SearchItem): SearchResult => ({ ...item, reviewCount: 0, averageRating: null });

export function createSearch(deps: SearchDeps) {
	const { store, dbTimeoutMs = DB_TIMEOUT_MS, saveWaitMs = SAVE_WAIT_MS, report = () => {}, ...catalogDeps } = deps;

	/** Saves fresh results; a failure is only a missed cache entry, so it is reported, not thrown. */
	async function save(kind: SearchKind, results: { item: SearchItem; listenCount: number }[]) {
		if (!store) return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const late = new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(new Error(`not saved within ${saveWaitMs} ms`)), saveWaitMs);
		});
		try {
			await Promise.race([store.save(kind, results.map(({ item, listenCount }) => ({ ...item, listenCount }))), late]);
		} catch (cause) {
			report(cause);
		} finally {
			clearTimeout(timer);
		}
	}

	const catalog = createCatalog({ ...catalogDeps, onResults: save });

	/** Database matches, or `null` when the database fails or takes longer than the limit. */
	async function fromDatabase(query: string, kind: SearchKind, limit: number): Promise<SearchResult[] | null> {
		if (!store) return null;
		const controller = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const timeout = new Promise<null>((resolve) => {
			timer = setTimeout(() => {
				controller.abort();
				resolve(null);
			}, dbTimeoutMs);
		});
		try {
			const found = store.find(query, kind, limit, controller.signal).then(
				(items) => unique(items).slice(0, limit),
				() => null
			);
			return await Promise.race([found, timeout]);
		} catch {
			return null;
		} finally {
			clearTimeout(timer);
		}
	}

	async function search(q: unknown, kind: unknown, options: SearchOptions = {}): Promise<MusicSearchOutcome> {
		const query = normalizeQuery(q);
		if (query === null) return { ok: false, status: 400, message: MESSAGES.query };
		if (!isSearchKind(kind)) return { ok: false, status: 400, message: MESSAGES.kind };
		const limit = Math.min(Math.max(Math.trunc(options.limit ?? RESULT_LIMIT), 1), RESULT_LIMIT);

		const lookup = async () =>
			(await options.allow?.()) === false
				? ({ ok: false, status: 429, message: LIMITED } as const)
				: catalog.search(query, kind);

		if (options.saved) {
			const local = await fromDatabase(query, kind, limit);
			return local
				? { ok: true, status: 200, items: local, source: 'database' }
				: { ok: false, status: 503, message: SAVED_UNAVAILABLE };
		}

		if (!options.more) {
			const local = await fromDatabase(query, kind, limit);
			if (local && local.length > 0) return { ok: true, status: 200, items: local, source: 'database' };
			const remote = await lookup();
			return remote.ok
				? { ok: true, status: 200, items: remote.items.slice(0, limit).map(unreviewed), source: 'musicbrainz' }
				: remote;
		}

		const [local, remote] = await Promise.all([fromDatabase(query, kind, limit), lookup()]);
		const known = local ?? [];
		if (!remote.ok) {
			// Saved results are still good when MusicBrainz is busy.
			return known.length > 0
				? { ok: true, status: 200, items: known, source: 'database', warning: remote.message }
				: remote;
		}
		const added = unique([...known, ...remote.items.map(unreviewed)]).slice(known.length, known.length + limit);
		return { ok: true, status: 200, items: [...known, ...added], source: 'musicbrainz' };
	}

	// MusicBrainz lookups for other pages share the search's queue, cache-free.
	return { search, musicbrainzGet: catalog.get };
}
