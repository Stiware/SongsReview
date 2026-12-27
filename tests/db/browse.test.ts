// Browsing the saved catalog (S17): who can read and write track lists, and addresses.
// Needs `aws amplifygen3 local run`. Rows created here are deleted by key.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';

const cli = (...args: string[]) => execFileSync('aws', ['amplifygen3', 'local', ...args], { encoding: 'utf8' });
const sql = (q: string): Record<string, unknown>[] => JSON.parse(cli('db', 'query', q, '--output', 'json'));
const api = cli('status', '--output', 'text', '--query', 'data.endpoint').trim();
const ALBUM = randomUUID();
const RUN = randomUUID().slice(0, 8);

const anon = (path: string, body?: unknown) =>
	fetch(`${api}/rest/${path}`, {
		method: body ? 'POST' : 'GET',
		headers: { apikey: 'hpk_v1.local', 'content-type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined
	});
const server = (path: string, body: unknown) =>
	execFileSync('curl', [
		'-s', '-o', '/dev/null', '-w', '%{http_code}', '-X', 'POST', `${api}/rest/${path}`,
		'--aws-sigv4', 'aws:amz:us-east-1:local', '--user', 'local:local',
		'-H', 'content-type: application/json', '-d', JSON.stringify(body)
	], { encoding: 'utf8' });
const track = (position: number, title: string) => ({
	disc: 1, position, mbid: randomUUID(), title, artist: 'Test', length_ms: 1000
});

after(() => {
	sql(`delete from public.album_tracks where album_mbid = '${ALBUM}' returning position`);
	sql(`delete from public.catalog_items where artist like '%${RUN}%' returning id`);
});

test('only the server saves track lists; anyone reads them', async () => {
	const body = { album: ALBUM, tracks: [track(1, 'One'), track(2, 'Two')] };
	assert.equal((await anon('rpc/save_album_tracks', body)).status, 401);
	assert.equal((await anon('album_tracks', { album_mbid: ALBUM, ...track(1, 'x') })).status, 401);
	assert.equal(sql(`select 1 from public.album_tracks where album_mbid = '${ALBUM}'`).length, 0);
	assert.match(server('rpc/save_album_tracks', body), /^20\d$/);
	assert.match(server('rpc/save_album_tracks', { album: ALBUM, tracks: [track(1, 'Uno')] }), /^20\d$/);
	const rows = await (await anon(`album_tracks?album_mbid=eq.${ALBUM}&order=position&select=title`)).json();
	assert.deepEqual(rows, [{ title: 'Uno' }, { title: 'Two' }]);
});

test('an artist is one entry, featured guests included, without expired rows', async () => {
	const add = (kind: string, title: string, artist: string, listens: number, expires = 'null') =>
		`('${kind}', '${randomUUID()}', '${title}', '${artist}', ${listens}, ${expires})`;
	sql(`insert into public.catalog_items (kind, mbid, title, artist, listen_count, expires_at) values
		${add('album', 'Disc', `Béta ${RUN}`, 5)}, ${add('song', 'Hit', `Béta ${RUN} feat. Someone`, 9)},
		${add('song', 'Old', `Béta ${RUN}`, 99, "now() - interval '1 day'")} returning id`);
	const [row, ...rest] = await (await anon('rpc/catalog_artists', { only_slug: `beta-${RUN}` })).json();
	assert.equal(rest.length, 0);
	assert.deepEqual(
		[row.name, row.album_count, row.song_count, row.listen_count, row.total],
		[`Béta ${RUN}`, 1, 1, 14, 1]
	);
});
