import type { LayoutServerLoad } from './$types';

// Every page knows who is signed in (S18b): only the id and display name, never the email.
export const load: LayoutServerLoad = ({ locals }) => ({
	user: locals.user ? { id: locals.user.id, name: locals.user.name } : null
});
