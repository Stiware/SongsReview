import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';
import { safeReturnPath, signInErrorMessage } from '$lib/auth';
import type { PageServerLoad } from './$types';

// /auth (S18a): only "Continue with Google". Signed-in users go straight back to the page they
// came from; Google, or the backend, sends failures back here with `?error=`.
export const load: PageServerLoad = ({ locals, url }) => {
	const back = safeReturnPath(url.searchParams.get('return'));
	if (locals.user) redirect(303, `${base}${back}`);
	return { back, error: signInErrorMessage(url.searchParams.get('error')) };
};
