import type { Handle } from '@sveltejs/kit';
import { sessionUser } from '$lib/server/auth';

// Every request learns who is signed in (S18b), so pages render the right state at once.
// Never fails the request: problems with the auth server mean signed out.
export const handle: Handle = async ({ event, resolve }) => {
	try {
		event.locals.user = await sessionUser(event.request, event.cookies);
	} catch {
		event.locals.user = null;
	}
	const response = await resolve(event);
	// A signed-in page shows the user's name: no shared cache may keep it.
	if (event.locals.user) response.headers.set('cache-control', 'private, no-store');
	return response;
};
