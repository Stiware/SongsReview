// The process-wide music search: one MusicBrainz queue and cache, with our database first
// (S14, S15). Server side only.
//
// Reads use the publishable key (row level security applies); saves use a service_role
// client signed with AWS SigV4, which never leaves the server. Locally the SDK signs with
// placeholder credentials; deployed it signs with the environment's role.
// AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY are read at runtime; without them
// the database is skipped and search works through MusicBrainz alone (S14c).

import { createHash } from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import type { Database } from '../../db.types';
import { createLimiter, visitorKey } from './limit';
import type { SearchKind } from './musicbrainz';
import { createSearch, type MusicSearchOutcome, type SearchOptions, type SearchResult, type SearchStore } from './search';

type Row = Database['public']['Functions']['search_catalog']['Returns'][number];

function toItem(row: Row, kind: SearchKind): SearchResult {
	return {
		mbid: row.mbid,
		kind,
		title: row.title,
		artist: row.artist,
		// Nullable in the table; `returns table` columns are typed non-null.
		album: (row.album as string | null) ?? null,
		coverUrl: (row.cover_url as string | null) ?? null,
		reviewCount: Number(row.review_count) || 0,
		averageRating: row.average_rating == null ? null : Number(row.average_rating)
	};
}

type Client = ReturnType<typeof createClient>;

let clients: { url: string; key: string; reader: Client; writer: Client } | null = null;

/**
 * The Data API clients, or `null` when AMPLIFY_BACKEND_URL or AMPLIFY_BACKEND_PUBLISHABLE_KEY
 * is missing. `reader` uses the publishable key (row level security applies); `writer` is
 * service_role (bypasses it): server side only, never sent to the browser.
 */
export function backendClients(): { reader: Client; writer: Client } | null {
	const url = env.AMPLIFY_BACKEND_URL;
	const key = env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
	if (!url || !key) return null;
	if (clients?.url !== url || clients.key !== key) {
		clients = {
			url,
			key,
			reader: createClient(url, key),
			writer: createClient(url, { awsCredentialsProvider: fromNodeProviderChain() })
		};
	}
	return { reader: clients.reader, writer: clients.writer };
}

const store: SearchStore = {
	async find(query, kind, limit, signal) {
		const db = backendClients();
		if (!db) throw new Error('backend not configured');
		const { data, error } = await db.reader
			.rpc('search_catalog', { q: query, search_kind: kind, max_results: limit })
			.abortSignal(signal);
		if (error) throw new Error(error.message);
		return ((data ?? []) as Row[]).map((row) => toItem(row, kind));
	},
	async save(kind, items) {
		const db = backendClients();
		if (!db || items.length === 0) return;
		const rows = items.map((it) => ({
			kind,
			mbid: it.mbid,
			title: it.title,
			artist: it.artist,
			album: it.album,
			cover_url: it.coverUrl,
			listen_count: it.listenCount
		}));
		const { error } = await db.writer.rpc('save_catalog_items', { items: rows }).abortSignal(AbortSignal.timeout(10_000));
		if (error) throw new Error(error.message);
	}
};

const music = createSearch({
	store,
	report: (cause) => console.error('search: results not saved', String((cause as Error)?.message ?? cause).slice(0, 200))
});

/**
 * A MusicBrainz web service GET (`path` relative to /ws/2/, e.g. `artist/<mbid>`), through the
 * same process-wide queue as the search: User-Agent, one request per second, 503 retried
 * within 10 s. Answers 503 when busy, 502 on any other failure.
 */
export function musicbrainzGet(
	path: string,
	params: Record<string, string>
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: 502 | 503; message: string }> {
	return music.musicbrainzGet(path, params);
}

/** 20 lookups a minute: ten full searches (songs and albums), or twenty new albums. */
const MAX_LOOKUPS = 20;
const inMemory = createLimiter({ max: MAX_LOOKUPS, windowMs: 60_000 });

/** Whether the visitor of this request may start one more MusicBrainz lookup (S24); counts it. */
export async function mayLookUp(event: Pick<RequestEvent, 'locals' | 'request' | 'getClientAddress'>): Promise<boolean> {
	const visitor = visitorKey({
		userId: event.locals.user?.id ?? null,
		headers: event.request.headers,
		address: () => event.getClientAddress()
	});
	try {
		const db = backendClients();
		if (!db) return inMemory.allow(visitor);
		const visitor_hash = createHash('sha256').update(visitor).digest('hex');
		const { data, error } = await db.writer
			.rpc('start_lookup', { visitor_hash, max_lookups: MAX_LOOKUPS })
			.abortSignal(AbortSignal.timeout(1500));
		if (error) throw new Error(error.message);
		return data !== false;
	} catch (cause) {
		console.error('limit: not counted in the database', String((cause as Error)?.message ?? cause).slice(0, 200));
		return inMemory.allow(visitor);
	}
}

export function searchMusic(q: unknown, kind: unknown, options?: SearchOptions): Promise<MusicSearchOutcome> {
	return music.search(q, kind, options);
}
