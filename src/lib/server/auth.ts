// The signed-in user of a request (S18b-S18d), wired to the backend. Server side only.
// AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY are read at runtime; without them
// everyone is signed out.

import type { Cookies } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { createServerAuth, getSessionCookie, type SessionCookie } from '@aws-amplifygen3/auth-js/server';
import { backendClients } from './catalog';
import { AUTH_TIMEOUT_MS, createProfileKeeper, latestReviewDate, readUser, type SessionUser } from './session';

function config(): { url: string; key: string } | null {
	const url = env.AMPLIFY_BACKEND_URL;
	const key = env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
	return url && key ? { url, key } : null;
}

/** `fetch` that gives up after the auth time limit. */
const limitedFetch: typeof fetch = (input, init) => {
	const limit = AbortSignal.timeout(AUTH_TIMEOUT_MS);
	const signal = init?.signal ? AbortSignal.any([init.signal, limit]) : limit;
	return fetch(input, { ...init, signal });
};

const profiles = createProfileKeeper({
	report: (status) => console.error(`profile not created: status ${status || 'none'}`),
	async insert(accessToken, displayName) {
		const cfg = config();
		if (!cfg) return 0;
		// The user's own client, so row level security applies (insert own row only).
		const db = createClient(cfg.url, cfg.key, { webTokenProvider: () => accessToken });
		const { status } = await db
			.from('profiles')
			.insert({ display_name: displayName })
			.abortSignal(AbortSignal.timeout(AUTH_TIMEOUT_MS));
		return status;
	}
});

/**
 * The request's user, or `null`. Visitors without a session cookie cost nothing; a failing or
 * slow auth server means signed out. A session the backend extends or ends during the read is
 * written back to the `sessionStore: 'cookie'` cookie. The first load of a session creates the
 * user's profile (S18c). The access token is for this request's own writes (S20c); it stays on
 * the server, never in page data.
 */
export async function sessionOf(
	request: Request,
	cookies: Cookies
): Promise<{ user: SessionUser; accessToken: string } | null> {
	const cfg = config();
	if (!cfg) return null;
	const baseUrl = `${cfg.url}/auth`;
	// The raw header, so values reach the backend exactly as the browser sent them.
	const header = request.headers.get('cookie') ?? '';
	const result = await readUser(getSessionCookie(header, { baseUrl }) !== null, () =>
		createServerAuth({
			baseUrl,
			publishableKey: cfg.key,
			cookies: header,
			fetch: limitedFetch,
			setCookies(list: SessionCookie[]) {
				for (const { name, value, options } of list) {
					// The value is already cookie-safe: keep SvelteKit from encoding it again.
					cookies.set(name, value, { ...options, encode: (v) => v });
				}
			}
		})
	);
	if (!result) return null;
	await profiles.ensure(result.user, result.accessToken);
	return result;
}

/** When the user last wrote a review (S18d), or `null` (none, or the read failed). */
export function latestReviewOf(userId: string): Promise<Date | null> {
	return latestReviewDate(async () => {
		const db = backendClients();
		if (!db) return null;
		const { data, error } = await db.reader
			.from('reviews')
			.select('created_at')
			.eq('user_id', userId)
			.order('created_at', { ascending: false })
			.limit(1)
			.abortSignal(AbortSignal.timeout(AUTH_TIMEOUT_MS));
		if (error) throw new Error(error.message);
		return (data?.[0]?.created_at as string | undefined) ?? null;
	});
}
