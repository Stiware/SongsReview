// Review rules shared by the server and the browser (S20a, S20b): the form, its limits and
// messages, and dates. Pure, with no `$lib`/`$app` imports, so `node --test` can load it.

import { hasVisibleText } from './auth.ts';
import { formatNumber } from './format.ts';

/** Longest review, in characters (code points), as the database counts them. */
export const MAX_REVIEW_LENGTH = 2000;
export const RATINGS = [1, 2, 3, 4, 5] as const;

export const REVIEW_MESSAGES = {
	signedOut: 'Inicia sesión para escribir una reseña.',
	rating: 'Elige una calificación de 1 a 5 estrellas.',
	empty: 'Escribe unas palabras sobre lo que te pareció.',
	tooLong: (n: number) =>
		`Las reseñas pueden tener hasta ${formatNumber(MAX_REVIEW_LENGTH)} caracteres; la tuya tiene ${formatNumber(n)}.`,
	invalid: 'Revisa los campos marcados.',
	unknownWork: 'No encontramos esta canción o este álbum en nuestro catálogo, así que todavía no se puede reseñar.',
	expired: 'Tu sesión caducó. Vuelve a iniciar sesión para guardar tu reseña; tu texto sigue abajo.',
	unavailable: 'No pudimos guardar tu reseña en este momento. Inténtalo de nuevo en un momento; tu texto sigue abajo.',
	refused: 'No se aceptó tu reseña. Revisa la calificación y el texto.',
	notSaved: 'No se pudo guardar tu reseña porque cambió o se eliminó mientras tanto. Inténtalo de nuevo.',
	exists: 'Ya habías reseñado esto. Tu texto de abajo no se guardó: guárdalo otra vez para reemplazar tu reseña anterior.',
	deleteSignedOut: 'Inicia sesión para eliminar tu reseña.',
	deleteExpired: 'Tu sesión caducó. Vuelve a iniciar sesión para eliminar la reseña.',
	notAllowed: 'Esa reseña no es tuya o ya se eliminó.',
	deleteUnavailable: 'No pudimos eliminar la reseña en este momento. Inténtalo de nuevo en un momento.'
} as const;

/** Length in characters (code points), as `char_length` counts it. */
export function textLength(value: string): number {
	let n = 0;
	for (const _ of value) n++;
	return n;
}

/** What the visitor typed, kept to show the form again. */
export interface ReviewValues {
	rating: string;
	body: string;
}

export type ReviewForm =
	| { ok: true; rating: number; body: string }
	| { ok: false; errors: { rating?: string; body?: string }; values: ReviewValues };

interface FormLike {
	get(name: string): unknown;
	getAll(name: string): unknown[];
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * Reads the review form: `rating` exactly "1" to "5", `body` with at least one visible character
 * and at most 2000 characters once CR LF line breaks are one and the ends are trimmed.
 */
export function readReviewForm(form: FormLike): ReviewForm {
	const values = { rating: text(form.get('rating')), body: text(form.get('body')) };
	const errors: { rating?: string; body?: string } = {};
	// Each field comes exactly once: which of two values was meant is not ours to guess.
	const once = (name: string) => form.getAll(name).length === 1;
	const rating = once('rating') && /^[1-5]$/.test(values.rating) ? Number(values.rating) : null;
	if (rating === null) errors.rating = REVIEW_MESSAGES.rating;
	const body = values.body.replace(/\r\n?/g, '\n').trim();
	const length = textLength(body);
	if (!once('body') || !hasVisibleText(body)) errors.body = REVIEW_MESSAGES.empty;
	else if (length > MAX_REVIEW_LENGTH) errors.body = REVIEW_MESSAGES.tooLong(length);
	if (rating === null || errors.body) return { ok: false, errors, values };
	return { ok: true, rating, body };
}

/** A review id from a form: a positive whole number, or `null`. */
export function readReviewId(value: unknown): number | null {
	return typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null;
}

/** A row of the `review_feed` view. */
export interface FeedRow {
	id: number;
	user_id: string;
	rating: number;
	body: string;
	created_at: string;
	updated_at: string;
	work_id: number;
	kind: 'song' | 'album';
	mbid: string;
	title: string;
	artist: string;
	slug: string;
	cover_url: string | null;
	album: string | null;
	author: string;
}

/** The feed columns the pages read. */
export const FEED_COLUMNS =
	'id,user_id,rating,body,created_at,updated_at,work_id,kind,mbid,title,artist,slug,cover_url,album,author';

/** A review as the song and album pages show it. */
export interface ReviewView {
	id: number;
	author: string;
	initial: string;
	rating: number;
	body: string;
	/** Written once, on the server. */
	when: string;
	iso: string;
	edited: boolean;
	mine: boolean;
	canDelete: boolean;
}
