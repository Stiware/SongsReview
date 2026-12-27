import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';
import type { PageServerLoad } from './$types';

// Uploading audio is not part of the plan; reviewing starts from the search (S20f).
export const load: PageServerLoad = () => redirect(308, `${base}/`);
