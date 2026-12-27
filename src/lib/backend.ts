// The browser's backend client, for sign-in (S18). Created once, and only in the browser: the
// server reads the session in `hooks.server.ts` instead.
// `sessionStore: 'cookie'` keeps a token-mode session (deployed, backend on another host) in a
// cookie on this site, so the server sees it on every page load (S18b). In cookie mode (the local
// stack) the backend's own cookie is used and this setting is ignored.
// The backend answers in Spanish (S21c). Only the URL and the publishable key reach the browser (inlined in `vite.config.ts`).

import { browser } from '$app/environment';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { LOCALE } from '$lib/format';

type Client = ReturnType<typeof createClient>;

let client: Client | undefined;

/** The page's client, or `null` on the server or when the backend is not configured. */
export function backend(): Client | null {
	if (!browser) return null;
	if (!client) {
		const url = import.meta.env.AMPLIFY_BACKEND_URL as string | undefined;
		const key = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY as string | undefined;
		if (!url || !key) return null;
		client = createClient(url, key, { auth: { sessionStore: 'cookie', locale: LOCALE } });
	}
	return client;
}
