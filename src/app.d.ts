// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** The signed-in user, set by `hooks.server.ts`; `null` when signed out. */
			user: import('$lib/server/session').SessionUser | null;
			/** The user's access token for this request's own writes (S20c). Server only: never in page data. */
			accessToken: string | null;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
