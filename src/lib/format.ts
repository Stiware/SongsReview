// Spanish words and formats shared by the pages (S21a, S21b): dates, numbers, counts and
// labels. Pure, with no `$lib`/`$app` imports, so `node --test` can load it and the server and
// the browser write the same text.

export const LOCALE = 'es';

const NUMBER = new Intl.NumberFormat(LOCALE);
const AVERAGE = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const DAY = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** "12.345": Spanish separators (four-digit numbers stay together, "1234"). */
export function formatNumber(n: number): string {
	return NUMBER.format(n);
}

/** An average rating with one decimal: "4,3". */
export function formatAverage(n: number): string {
	return AVERAGE.format(n);
}

/** Singular and plural of the things the pages count. */
const WORDS = {
	review: ['reseña', 'reseñas'],
	song: ['canción', 'canciones'],
	album: ['álbum', 'álbumes'],
	artist: ['artista', 'artistas'],
	listen: ['reproducción', 'reproducciones'],
	savedAlbum: ['álbum guardado', 'álbumes guardados'],
	savedArtist: ['artista guardado', 'artistas guardados'],
	savedSong: ['canción guardada', 'canciones guardadas']
} as const;

export type Counted = keyof typeof WORDS;

/** "1 reseña", "12.345 reproducciones". */
export function countText(n: number, what: Counted): string {
	const [one, many] = WORDS[what];
	return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

/** "ahora mismo", "hace 5 min", "hace 3 h", "hace 2 días", then "28 dic 2026". */
export function formatWhen(date: Date, now: Date): string {
	const ms = Math.max(0, now.getTime() - date.getTime());
	const minutes = Math.floor(ms / 60_000);
	if (minutes < 1) return 'ahora mismo';
	if (minutes < 60) return `hace ${minutes} min`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `hace ${hours} h`;
	const days = Math.floor(hours / 24);
	if (days < 7) return `hace ${days} ${days === 1 ? 'día' : 'días'}`;
	return DAY.format(date);
}

/** A rating as a screen reader hears it: "4 de 5". */
export function ratingText(rating: number): string {
	return `${rating} de 5`;
}

/** "Canción" or "Álbum". */
export function kindLabel(kind: 'song' | 'album'): string {
	return kind === 'album' ? 'Álbum' : 'Canción';
}

/** The reviews of an item in one line: "Sin reseñas todavía" or "★ 4,8 · 6 reseñas". */
export function reviewSummary(count: number, average: number | null): string {
	if (count === 0) return 'Sin reseñas todavía';
	const counted = countText(count, 'review');
	return average === null ? counted : `★ ${formatAverage(average)} · ${counted}`;
}
