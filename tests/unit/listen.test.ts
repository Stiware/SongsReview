// "Listen on" search links (S13): no network.
// Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listenLinks } from '../../src/lib/listen.ts';

test('six platforms, in order, searching for title and artist', () => {
	const links = listenLinks('Blinding Lights', 'The Weeknd');
	assert.deepEqual(links, [
		{ platform: 'Spotify', url: 'https://open.spotify.com/search/Blinding%20Lights%20The%20Weeknd' },
		{ platform: 'Apple Music', url: 'https://music.apple.com/us/search?term=Blinding%20Lights%20The%20Weeknd' },
		{ platform: 'YouTube', url: 'https://www.youtube.com/results?search_query=Blinding%20Lights%20The%20Weeknd' },
		{ platform: 'YouTube Music', url: 'https://music.youtube.com/search?q=Blinding%20Lights%20The%20Weeknd' },
		{ platform: 'Deezer', url: 'https://www.deezer.com/search/Blinding%20Lights%20The%20Weeknd' },
		{ platform: 'Tidal', url: 'https://listen.tidal.com/search?q=Blinding%20Lights%20The%20Weeknd' }
	]);
});

test('slashes, accents and ampersands are encoded, never breaking the URL', () => {
	const cases: [string, string, string][] = [
		['Back in Black', 'AC/DC', 'Back%20in%20Black%20AC%2FDC'],
		['Halo', 'Beyoncé', 'Halo%20Beyonc%C3%A9'],
		['Rock & Roll', 'Led Zeppelin', 'Rock%20%26%20Roll%20Led%20Zeppelin'],
		['What?', '#1 Fan + co', 'What%3F%20%231%20Fan%20%2B%20co']
	];
	for (const [title, artist, encoded] of cases) {
		for (const { platform, url } of listenLinks(title, artist)) {
			if (platform === 'Deezer') continue;
			assert.ok(url.endsWith(encoded), `${platform}: ${url}`);
			const parsed = new URL(url);
			const text = parsed.search
				? [...parsed.searchParams.values()][0]
				: decodeURIComponent(parsed.pathname.split('/').pop() ?? '');
			assert.equal(text, `${title} ${artist}`, platform);
		}
	}
});

test('Deezer gets spaces instead of slashes, since it answers 404 to an encoded slash in its path', () => {
	const deezer = (t: string, a: string) => listenLinks(t, a).find((l) => l.platform === 'Deezer')?.url;
	assert.equal(deezer('Back in Black', 'AC/DC'), 'https://www.deezer.com/search/Back%20in%20Black%20AC%20DC');
	assert.equal(deezer('Halo', 'Beyoncé'), 'https://www.deezer.com/search/Halo%20Beyonc%C3%A9');
	assert.equal(deezer('Rock & Roll', 'Led Zeppelin'), 'https://www.deezer.com/search/Rock%20%26%20Roll%20Led%20Zeppelin');
});

test('surrounding and repeated spaces are collapsed', () => {
	const [spotify] = listenLinks('  Yesterday ', ' The  Beatles ');
	assert.equal(spotify.url, 'https://open.spotify.com/search/Yesterday%20The%20Beatles');
});
