// Saving works and reading reviews (S20c, S20d, S20g), through the Data API of the local
// stack. Needs `aws amplifygen3 local run`; run with `pnpm run test:db`.
// Every row and user created here is deleted by key at the end; nothing else is touched.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';

const run = promisify(execFile);
const KEY = 'hpk_v1.local';
const RUN = randomUUID().slice(0, 8);
const PASSWORD = randomUUID();

type Row = Record<string, unknown>;
type Reply = { status: number; body: any };
type User = { id: string; email: string; jwt: string };

let api: string;
let alice: User;
let bob: User;
const emails: string[] = [];

// Fixtures: a live catalog song and album, an expired song, a track of the album that is
// not in the catalog, and an id nobody saved.
const SONG = randomUUID();
const SONG2 = randomUUID();
const ALBUM = randomUUID();
const EXPIRED = randomUUID();
const TRACK = randomUUID();
const UNKNOWN = randomUUID();
const CATALOG = [SONG, SONG2, ALBUM, EXPIRED];
const ALL = [...CATALOG, TRACK, UNKNOWN];
const COVER = `https://coverartarchive.org/release-group/${ALBUM}/front-500`;

function cli(...args: string[]): string {
	return execFileSync('aws', ['amplifygen3', 'local', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

// Runs as the table owner, which bypasses RLS: fixtures and read-back only.
function sql(query: string): Row[] {
	return JSON.parse(cli('db', 'query', query, '--output', 'json'));
}

const list = (ids: string[]) => ids.map((id) => `'${id}'`).join(', ');

async function call(user: User | null, method: string, path: string, body?: unknown): Promise<Reply> {
	const response = await fetch(`${api}/rest/${path}`, {
		method,
		headers: {
			apikey: KEY,
			'content-type': 'application/json',
			prefer: 'return=representation',
			...(user && { authorization: `Bearer ${user.jwt}` })
		},
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	const text = await response.text();
	return { status: response.status, body: text ? JSON.parse(text) : null };
}

/** The server role (service_role): a SigV4-signed request, any credentials locally. */
async function server(method: string, path: string, body?: unknown): Promise<Reply> {
	const { stdout } = await run('curl', [
		'-s', '-w', '\n%{http_code}', '-X', method, `${api}/rest/${path}`,
		'--aws-sigv4', 'aws:amz:us-east-1:local', '--user', 'local:local',
		'-H', 'content-type: application/json', '-H', 'prefer: return=representation',
		...(body === undefined ? [] : ['-d', JSON.stringify(body)])
	]);
	const at = stdout.lastIndexOf('\n');
	const text = stdout.slice(0, at);
	return { status: Number(stdout.slice(at + 1)), body: text ? JSON.parse(text) : null };
}

const saveWork = (kind: string, mbid: string) => server('POST', 'rpc/save_work', { work_kind: kind, work_mbid: mbid });

async function signUp(name: string): Promise<User> {
	const email = `reviews-${name}-${RUN}@example.com`;
	const headers = { apikey: KEY, 'content-type': 'application/json', origin: api };
	const created = await fetch(`${api}/auth/sign-up/email`, { method: 'POST', headers, body: JSON.stringify({ email, password: PASSWORD, name }) });
	assert.equal(created.status, 200, await created.clone().text());
	emails.push(email);
	const session = await fetch(`${api}/auth/sign-in/email`, { method: 'POST', headers, body: JSON.stringify({ email, password: PASSWORD }) });
	assert.equal(session.status, 200, await session.clone().text());
	const cookie = session.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
	const { token: jwt } = await (await fetch(`${api}/auth/token`, { headers: { ...headers, cookie } })).json();
	const { user } = await session.json();
	return { id: user.id, email, jwt };
}

const worksOf = (mbid: string) =>
	sql(`select id, kind, title, artist, artist_slug, slug, cover_url from public.works where mbid = '${mbid}' order by kind`);

before(async () => {
	api = cli('status', '--output', 'text', '--query', 'data.endpoint').trim();
	sql(
		`insert into public.catalog_items (kind, mbid, title, artist, album, cover_url, listen_count, expires_at) values
		('song', '${SONG}', 'Zebra Song ${RUN}', 'Zoë Artist feat. Guest', 'Zebra Album ${RUN}', null, 5, now() + interval '1 day'),
		('song', '${SONG2}', 'Second ${RUN}', 'Zoë Artist', null, null, 1, now() + interval '1 day'),
		('album', '${ALBUM}', 'Zebra Album ${RUN}', 'Zoë Artist', null, '${COVER}', 9, now() + interval '1 day'),
		('song', '${EXPIRED}', 'Old ${RUN}', 'Zoë Artist', null, null, 1, now() - interval '1 day')
		returning id`
	);
	sql(
		`insert into public.album_tracks (album_mbid, disc, position, mbid, title, artist, length_ms)
		values ('${ALBUM}', 1, 1, '${TRACK}', 'Track ${RUN}', 'Zoë Artist', 1000) returning mbid`
	);
	[alice, bob] = [await signUp('alice'), await signUp('bob')];
	for (const [user, name] of [[alice, 'Alice'], [bob, 'Bob']] as const) {
		const reply = await call(user, 'POST', 'profiles', { display_name: name });
		assert.equal(reply.status, 201, JSON.stringify(reply));
	}
});

after(() => {
	const cleanup = [
		() => sql(`delete from public.works where mbid in (${list(ALL)}) returning id`),
		() => sql(`delete from public.album_tracks where album_mbid = '${ALBUM}' returning mbid`),
		() => sql(`delete from public.catalog_items where mbid in (${list(CATALOG)}) returning id`),
		...emails.map((email) => () => cli('backend', 'user', 'delete', '--email', email, '--yes'))
	];
	for (const step of cleanup) {
		try {
			step();
		} catch (error) {
			console.error('cleanup failed:', (error as Error).message);
		}
	}
});

test('only the server saves works: visitors and users cannot call save_work', async () => {
	for (const user of [null, alice]) {
		const reply = await call(user, 'POST', 'rpc/save_work', { work_kind: 'song', work_mbid: SONG });
		assert.ok([401, 403].includes(reply.status), JSON.stringify(reply));
		assert.equal(reply.body.code, '42501');
	}
	assert.deepEqual(worksOf(SONG), []);
});

test('a catalog song is saved once, with its title, artist, addresses and cover', async () => {
	const first = await saveWork('song', SONG);
	assert.equal(first.status, 200, JSON.stringify(first));
	assert.equal(typeof first.body, 'number');
	const again = await saveWork('song', SONG);
	assert.equal(again.body, first.body);
	assert.deepEqual(worksOf(SONG), [
		{
			id: String(first.body),
			kind: 'song',
			title: `Zebra Song ${RUN}`,
			artist: 'Zoë Artist feat. Guest',
			artist_slug: 'zoe-artist',
			slug: `zebra-song-${RUN.toLowerCase()}`,
			cover_url: null
		}
	]);
});

test('an album comes from the catalog, and a saved track takes its cover from its album', async () => {
	const album = await saveWork('album', ALBUM);
	assert.equal(album.status, 200, JSON.stringify(album));
	assert.equal(worksOf(ALBUM)[0].cover_url, COVER);
	const track = await saveWork('song', TRACK);
	assert.equal(track.status, 200, JSON.stringify(track));
	const [row] = worksOf(TRACK);
	assert.equal(row.title, `Track ${RUN}`);
	assert.equal(row.cover_url, COVER);
});

test('ids we have not saved, expired rows and the wrong kind are refused', async () => {
	for (const [kind, mbid] of [['song', UNKNOWN], ['song', EXPIRED], ['album', SONG2], ['album', TRACK]]) {
		const reply = await saveWork(kind, mbid);
		assert.equal(reply.status, 200, JSON.stringify(reply));
		assert.equal(reply.body, null, `${kind} ${mbid}`);
		assert.deepEqual(sql(`select id from public.works where kind = '${kind}' and mbid = '${mbid}'`), []);
	}
	const bad = await saveWork('video', SONG2);
	assert.equal(bad.status, 400, JSON.stringify(bad));
});

test('two people reviewing the same new song at once end with one work and two reviews', async () => {
	const write = async (user: User) => {
		const saved = await saveWork('song', SONG2);
		assert.equal(saved.status, 200, JSON.stringify(saved));
		return call(user, 'POST', 'reviews', { work_id: saved.body, rating: user === alice ? 5 : 2, body: 'Same time' });
	};
	const replies = await Promise.all([write(alice), write(bob)]);
	assert.deepEqual(replies.map((r) => r.status), [201, 201], JSON.stringify(replies));
	const works = worksOf(SONG2);
	assert.equal(works.length, 1);
	assert.equal(Number(sql(`select count(*)::int as n from public.reviews where work_id = ${Number(works[0].id)}`)[0].n), 2);
});

test('averages and counts come from a security-invoker view anyone can read', async () => {
	const [work] = worksOf(SONG2);
	const reply = await call(null, 'GET', `work_ratings?kind=eq.song&mbid=eq.${SONG2}`);
	assert.equal(reply.status, 200, JSON.stringify(reply));
	assert.deepEqual(reply.body, [{ work_id: Number(work.id), kind: 'song', mbid: SONG2, review_count: 2, average_rating: 3.5 }]);
	const views = sql(
		`select relname, reloptions from pg_class where relname in ('work_ratings', 'review_feed') order by relname`
	);
	assert.deepEqual(
		views.map((v) => [v.relname, v.reloptions]),
		[['review_feed', '{security_invoker=true}'], ['work_ratings', '{security_invoker=true}']]
	);
	// Search uses the same numbers (S14a).
	const search = await call(null, 'POST', 'rpc/search_catalog', { q: `Second ${RUN}`, search_kind: 'song' });
	assert.equal(search.status, 200, JSON.stringify(search));
	const found = search.body.find((r: Row) => r.mbid === SONG2);
	assert.equal(found?.reviewed, true);
	assert.equal(found?.review_count, 2);
	assert.equal(Number(found?.average_rating), 3.5);
});

test('the feed shows each review with its work, album and author, newest first', async () => {
	const [song] = worksOf(SONG);
	const created = await call(alice, 'POST', 'reviews', { work_id: song.id, rating: 4, body: 'Line 1\nLine 2' });
	assert.equal(created.status, 201, JSON.stringify(created));
	const reply = await call(null, 'GET', `review_feed?mbid=in.(${SONG},${SONG2})&order=created_at.desc,id.desc`);
	assert.equal(reply.status, 200, JSON.stringify(reply));
	assert.equal(reply.body.length, 3);
	const first = reply.body[0];
	assert.equal(first.id, created.body[0].id);
	assert.equal(first.user_id, alice.id);
	assert.equal(first.author, 'Alice');
	assert.equal(first.body, 'Line 1\nLine 2');
	assert.equal(first.kind, 'song');
	assert.equal(first.mbid, SONG);
	assert.equal(first.title, `Zebra Song ${RUN}`);
	assert.equal(first.slug, `zebra-song-${RUN.toLowerCase()}`);
	assert.equal(first.album, `Zebra Album ${RUN}`);
	assert.deepEqual(new Set(reply.body.slice(1).map((r: Row) => r.author)), new Set(['Alice', 'Bob']));
	// Signed-in readers get the same rows.
	assert.equal((await call(bob, 'GET', `review_feed?mbid=eq.${SONG}`)).body.length, 1);
});

test("a user's update and delete reach only their own review; an admin row is not needed for that", async () => {
	const [song] = worksOf(SONG2);
	const mine = await call(bob, 'GET', `reviews?work_id=eq.${song.id}&user_id=eq.${bob.id}`);
	const theirs = await call(bob, 'GET', `reviews?work_id=eq.${song.id}&user_id=eq.${alice.id}`);
	assert.equal(mine.body.length, 1);
	const own = await call(bob, 'PATCH', `reviews?work_id=eq.${song.id}&user_id=eq.${bob.id}`, { rating: 3, body: 'Edited' });
	assert.equal(own.body.length, 1);
	assert.deepEqual(await call(bob, 'PATCH', `reviews?id=eq.${theirs.body[0].id}`, { rating: 1 }).then((r) => r.body), []);
	assert.deepEqual(await call(bob, 'DELETE', `reviews?id=eq.${theirs.body[0].id}`).then((r) => r.body), []);
	assert.equal(Number(sql(`select rating from public.reviews where id = ${Number(theirs.body[0].id)}`)[0].rating), 5);
});
