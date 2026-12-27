// The server's view of the signed-in user (S18b-S18d). Pure: the auth reader, the profile
// insert and the review read are injected, so `node --test` can load this file.

import { displayNameFor } from '../auth.ts';

/** A slower auth server or database counts as no answer: signed out, or no date. */
export const AUTH_TIMEOUT_MS = 3000;

export interface SessionUser {
	id: string;
	/** The display name: the Google name, trimmed, or "Listener". */
	name: string;
	/** Server side only; never sent to the page. */
	email?: string;
}

export interface AuthReader {
	getSession(): Promise<{
		data: { session: { access_token: string; user: { id: string; name?: string; email?: string } } | null };
		error: unknown;
	}>;
}

/** Resolves with `fallback` after `ms`, or when `run` throws or rejects. */
async function within<T>(ms: number, fallback: T, run: () => Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<T>((resolve) => {
		timer = setTimeout(() => resolve(fallback), ms);
	});
	try {
		return await Promise.race([Promise.resolve().then(run).catch(() => fallback), late]);
	} finally {
		clearTimeout(timer);
	}
}

/**
 * The user of a request, or `null` when signed out. Without a session cookie the auth server is
 * not asked at all; a failing or slow one (over `timeoutMs`) means signed out.
 */
export function readUser(
	hasSessionCookie: boolean,
	makeReader: () => AuthReader,
	timeoutMs = AUTH_TIMEOUT_MS
): Promise<{ user: SessionUser; accessToken: string } | null> {
	if (!hasSessionCookie) return Promise.resolve(null);
	return within(timeoutMs, null, async () => {
		const { data } = await makeReader().getSession();
		const session = data?.session;
		const raw = session?.user;
		if (!session?.access_token || !raw || typeof raw.id !== 'string' || raw.id === '') return null;
		const user: SessionUser = { id: raw.id, name: displayNameFor(raw.name) };
		if (typeof raw.email === 'string') user.email = raw.email;
		return { user, accessToken: session.access_token };
	});
}

/** Pause after a failed profile insert, so an outage does not slow every page. */
export const PROFILE_RETRY_MS = 30_000;

export interface ProfileKeeperDeps {
	/**
	 * Inserts the user's own `profiles` row with this display name, as the user (row level
	 * security applies). Resolves with the HTTP status: 201 created, 409 already there.
	 */
	insert(accessToken: string, displayName: string): Promise<number>;
	timeoutMs?: number;
	now?: () => number;
	/** Told the HTTP status of a failed insert; 0 when there was no answer. */
	report?: (status: number) => void;
	/** Users remembered as having a profile in this process. */
	maxKnown?: number;
}

/**
 * Creates each user's profile once (S18c): the first page load of a session inserts it; an
 * existing row (409) is left as it is, so later sign-ins never overwrite it. Concurrent loads of
 * one user share one insert. Never throws; a failure is tried again after a pause.
 */
export function createProfileKeeper(deps: ProfileKeeperDeps) {
	const { insert, timeoutMs = AUTH_TIMEOUT_MS, now = Date.now, report = () => {}, maxKnown = 10_000 } = deps;
	const known = new Set<string>();
	const pending = new Map<string, Promise<void>>();
	const failedAt = new Map<string, number>();

	async function attempt(user: SessionUser, accessToken: string) {
		const status = await within(timeoutMs, 0, () => insert(accessToken, user.name));
		if (status === 201 || status === 409) {
			failedAt.delete(user.id);
			known.add(user.id);
			if (known.size > maxKnown) known.delete(known.values().next().value as string);
			return;
		}
		report(status);
		failedAt.set(user.id, now());
		if (failedAt.size > maxKnown) failedAt.delete(failedAt.keys().next().value as string);
	}

	function ensure(user: SessionUser, accessToken: string): Promise<void> {
		if (known.has(user.id)) return Promise.resolve();
		const failed = failedAt.get(user.id);
		if (failed !== undefined && now() - failed < PROFILE_RETRY_MS) return Promise.resolve();
		let running = pending.get(user.id);
		if (!running) {
			running = attempt(user, accessToken).finally(() => pending.delete(user.id));
			pending.set(user.id, running);
		}
		return running;
	}

	return { ensure };
}

/**
 * The user's latest review date (S18d), or `null` when there is none or the read fails, is
 * slow or answers something that is not a date: the home then shows search first.
 */
export async function latestReviewDate(
	read: () => Promise<string | null>,
	timeoutMs = AUTH_TIMEOUT_MS
): Promise<Date | null> {
	const value = await within(timeoutMs, null, read);
	if (typeof value !== 'string') return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}
