// "Listen on" links (S13): each platform's own search, built from title and artist.
// Search links only: no ids, no metadata copied from any platform.

export interface ListenLink {
	platform: string;
	url: string;
}

/** Platform name, search URL prefix, and whether the text goes in the URL path. */
const PLATFORMS: [platform: string, prefix: string, slashFree?: boolean][] = [
	['Spotify', 'https://open.spotify.com/search/'],
	['Apple Music', 'https://music.apple.com/us/search?term='],
	['YouTube', 'https://www.youtube.com/results?search_query='],
	['YouTube Music', 'https://music.youtube.com/search?q='],
	// Deezer answers 404 to an encoded slash in its path, so "AC/DC" becomes "AC DC".
	['Deezer', 'https://www.deezer.com/search/', true],
	['Tidal', 'https://listen.tidal.com/search?q=']
];

const tidy = (text: string) => text.trim().split(/\s+/).join(' ');

export function listenLinks(title: string, artist: string): ListenLink[] {
	const text = tidy(`${title} ${artist}`);
	return PLATFORMS.map(([platform, prefix, slashFree]) => ({
		platform,
		url: prefix + encodeURIComponent(slashFree ? tidy(text.replaceAll('/', ' ')) : text)
	}));
}
