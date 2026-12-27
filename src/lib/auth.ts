// Sign-in rules shared by the server and the browser (S18a, S18c). Pure, with no `$lib`/`$app`
// imports, so `node --test` can load it.

export const AUTH_PATH = '/auth';
export const HOME_PATH = '/';
/** Longest profile name, in characters (code points), as the database counts them. */
export const MAX_NAME_LENGTH = 50;
/** The profile name of a user whose Google account has no name. */
export const FALLBACK_NAME = 'Oyente';
const MAX_RETURN_LENGTH = 2000;

export const AUTH_MESSAGES = {
	notConfigured: 'El inicio de sesión con Google todavía no está configurado. Vuelve a intentarlo más tarde.',
	cancelled: 'Cancelaste el inicio de sesión. Puedes volver a intentarlo cuando quieras.',
	failed: 'No se pudo iniciar sesión con Google. Inténtalo de nuevo.',
	unreachable: 'No podemos conectar con el servidor de inicio de sesión. Inténtalo de nuevo en un momento.',
	signOutFailed: 'No se pudo cerrar la sesión. Inténtalo de nuevo.'
} as const;

const CONTROL = /\p{Cc}/u;

/**
 * The page to go back to after signing in: a path of this site, with its query and fragment.
 * Anything else (another host, a scheme, backslashes, control characters, `/auth` itself)
 * gives the home.
 */
export function safeReturnPath(value: unknown): string {
	if (typeof value !== 'string' || value.length > MAX_RETURN_LENGTH) return HOME_PATH;
	if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\') || CONTROL.test(value)) return HOME_PATH;
	let url: URL;
	try {
		url = new URL(value, 'http://site.invalid');
	} catch {
		return HOME_PATH;
	}
	if (url.origin !== 'http://site.invalid' || url.pathname.startsWith('//')) return HOME_PATH;
	if (url.pathname === AUTH_PATH || url.pathname.startsWith(`${AUTH_PATH}/`)) return HOME_PATH;
	return `${url.pathname}${url.search}${url.hash}`;
}

/** The "Sign in" link of a page: `/auth`, with the page to come back to unless it is the home. */
export function signInHref(path: string): string {
	const back = safeReturnPath(path);
	return back === HOME_PATH ? AUTH_PATH : `${AUTH_PATH}?${new URLSearchParams({ return: back })}`;
}

/** Blank by any definition, at least as strict as `has_visible_text` in the database. */
const BLANK = /^[\s\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]*$/u;

/** At least one character that can be seen: the app's side of `has_visible_text` (S19f). */
export function hasVisibleText(value: string): boolean {
	return !BLANK.test(value);
}

/**
 * The `profiles.display_name` for a Google name (S18c): control characters become spaces, the
 * ends are trimmed, and at most 50 characters (code points) are kept. No name, or a blank one,
 * gives "Oyente".
 */
export function displayNameFor(name: unknown): string {
	if (typeof name !== 'string') return FALLBACK_NAME;
	const clean = name.replace(/\p{Cc}/gu, ' ').trim();
	const cut = Array.from(clean).slice(0, MAX_NAME_LENGTH).join('').trimEnd();
	return hasVisibleText(cut) ? cut : FALLBACK_NAME;
}

/** The first character of a name, upper case, for the header's avatar. */
export function initialOf(name: string): string {
	const first = Array.from(name.trim())[0];
	return (first ?? FALLBACK_NAME[0]).toLocaleUpperCase();
}

/**
 * The sentence for a failed sign-in: an `error` code the backend or Google sent back, or an
 * SDK error's code. `status` 0 means the auth server could not be reached.
 */
export function signInErrorMessage(code: string | null | undefined, status?: number): string | null {
	if (status === 0) return AUTH_MESSAGES.unreachable;
	if (!code) return null;
	if (code === 'PROVIDER_NOT_FOUND') return AUTH_MESSAGES.notConfigured;
	if (code === 'access_denied') return AUTH_MESSAGES.cancelled;
	return AUTH_MESSAGES.failed;
}
