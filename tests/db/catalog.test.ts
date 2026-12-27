// Saved catalog and database search (S14a, S15a, S15b, S15d), through the Data API of the
// local stack. Needs `aws amplifygen3 local run`; run with `pnpm run test:db`.
// The seeded catalog stays in the database: every row created here carries a random
// token and is deleted by key at the end; nothing else is touched.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';

const KEY = 'hpk_v1.local';
const RUN = randomUUID().slice(0, 8);
const PASSWORD = randomUUID();

/** A word of 14 random letters, so no seeded row matches it. */
function token(): string {
	return Array.from(randomUUID().replaceAll('-', '').slice(0, 14), (c) =>
		String.fromCharCode(97 + (parseInt(c, 16) % 26))
	).join('');
}

const TOK = token();

type Row = Record<string, unknown>;
type Reply = { status: number; body: any };
type User = { id: string; email: string; jwt: string };

let api: string;
let alice: User;
const emails: string[] = [];
const mbids: string[] = [];

function cli(...args: string[]): string {
	return execFileSync('aws', ['amplifygen3', 'local', ...args], {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe']
	});
}

// Runs as the table owner, which bypasses RLS: fixtures and read-back only.
function sql(query: string): Row[] {
	return JSON.parse(cli('db', 'query', query, '--output', 'json'));
}

const quote = (s: string) => `'${s.replaceAll("'", "''")}'`;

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
function server(method: string, path: string, body?: unknown): Reply {
	const out = execFileSync(
		'curl',
		[
			'-s', '-w', '\n%{http_code}', '-X', method, `${api}/rest/${path}`,
			'--aws-sigv4', 'aws:amz:us-east-1:local', '--user', 'local:local',
			'-H', 'content-type: application/json', '-H', 'prefer: return=representation',
			...(body === undefined ? [] : ['-d', JSON.stringify(body)])
		],
		{ encoding: 'utf8' }
	);
	const at = out.lastIndexOf('\n');
	const text = out.slice(0, at);
	return { status: Number(out.slice(at + 1)), body: text ? JSON.parse(text) : null };
}

async function signUp(name: string): Promise<User> {
	const email = `${name}-${RUN}@example.com`;
	const headers = { apikey: KEY, 'content-type': 'application/json', origin: api };
	const created = await fetch(`${api}/auth/sign-up/email`, {
		method: 'POST',
		headers,
		body: JSON.stringify({ email, password: PASSWORD, name })
	});
	assert.equal(created.status, 200, await created.clone().text());
	emails.push(email);
	const session = await fetch(`${api}/auth/sign-in/email`, {
		method: 'POST',
		headers,
		body: JSON.stringify({ email, password: PASSWORD })
	});
	assert.equal(session.status, 200, await session.clone().text());
	const cookie = session.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
	const token = await fetch(`${api}/auth/token`, { headers: { ...headers, cookie } });
	const { token: jwt } = await token.json();
	const { user } = await session.json();
	return { id: user.id, email, jwt };
}

type Item = {
	kind?: string;
	title: string;
	artist?: string;
	album?: string | null;
	listen_count?: number;
	expires_at?: string | null;
};

/** Inserts catalog rows as the table owner; returns their MBIDs in order. */
function addItems(...items: Item[]): string[] {
	const ids = items.map(() => randomUUID());
	mbids.push(...ids);
	const values = items.map(
		(it, i) =>
			`(${quote(it.kind ?? 'song')}, '${ids[i]}', ${quote(it.title)}, ${quote(it.artist ?? 'Test artist')}, ` +
			`${it.album == null ? 'null' : quote(it.album)}, ${it.listen_count ?? 0}, ` +
			`${it.expires_at === undefined ? "now() + interval '1 day'" : it.expires_at === null ? 'null' : quote(it.expires_at)})`
	);
	sql(
		`insert into public.catalog_items (kind, mbid, title, artist, album, listen_count, expires_at)
		values ${values.join(', ')} returning mbid`
	);
	return ids;
}

async function find(q: string, kind = 'song', user: User | null = null): Promise<Row[]> {
	const reply = await call(user, 'POST', 'rpc/search_catalog', { q, search_kind: kind, max_results: 25 });
	assert.equal(reply.status, 200, JSON.stringify(reply));
	return reply.body;
}

const titles = (rows: Row[]) => rows.map((r) => r.title);

function assertDenied(reply: Reply) {
	assert.ok([401, 403].includes(reply.status), JSON.stringify(reply));
	assert.equal(reply.body.code, '42501');
}

before(async () => {
	api = cli('status', '--output', 'text', '--query', 'data.endpoint').trim();
	alice = await signUp('catalog');
	const profile = await call(alice, 'POST', 'profiles', { display_name: 'Tester' });
	assert.equal(profile.status, 201, JSON.stringify(profile));
});

after(() => {
	const list = mbids.map((id) => `'${id}'`).join(', ');
	const cleanup = [
		() => mbids.length && sql(`delete from public.works where mbid in (${list}) returning id`),
		() => mbids.length && sql(`delete from public.catalog_items where mbid in (${list}) returning id`),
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

// S15a: anyone reads, only the server writes.

test('signed-out and signed-in users read catalog_items but cannot write it', async () => {
	const [id] = addItems({ title: `Readable ${TOK}` });
	const original = sql(`select * from public.catalog_items where mbid = '${id}'`);
	for (const user of [null, alice]) {
		assert.equal((await call(user, 'GET', `catalog_items?mbid=eq.${id}`)).body.length, 1);
		assertDenied(
			await call(user, 'POST', 'catalog_items', { kind: 'song', mbid: randomUUID(), title: 'x', artist: 'x' })
		);
		assertDenied(await call(user, 'PATCH', `catalog_items?mbid=eq.${id}`, { title: 'x' }));
		assertDenied(await call(user, 'DELETE', `catalog_items?mbid=eq.${id}`));
		assertDenied(
			await call(user, 'POST', 'rpc/save_catalog_items', {
				items: [{ kind: 'song', mbid: id, title: 'x', artist: 'x', listen_count: 1 }]
			})
		);
	}
	assert.deepEqual(sql(`select * from public.catalog_items where mbid = '${id}'`), original);
});

test('the server writes catalog_items, once per kind and MBID', async () => {
	const id = randomUUID();
	mbids.push(id);
	const row = { kind: 'album', mbid: id, title: `Server ${TOK}`, artist: 'x' };
	assert.equal(server('POST', 'catalog_items', row).status, 201);
	assert.equal(server('POST', 'catalog_items', row).status, 409);
	assert.equal(server('POST', 'catalog_items', { ...row, kind: 'song' }).status, 201);
	assert.equal(server('PATCH', `catalog_items?mbid=eq.${id}&kind=eq.album`, { title: 'Renamed' }).status, 200);
	assert.equal(server('DELETE', `catalog_items?mbid=eq.${id}`).body.length, 2);
});

test('saving renews a row for 30 days, keeps the starting catalog permanent and deletes expired rows', async () => {
	const [kept, renewed, expired] = addItems(
		{ title: `Permanent ${TOK}`, expires_at: null },
		{ title: `Renewed ${TOK}`, expires_at: new Date(Date.now() + 3600_000).toISOString() },
		{ title: `Expired ${TOK}`, expires_at: '2001-01-01T00:00:00Z' }
	);
	const fresh = randomUUID();
	mbids.push(fresh);
	const item = (mbid: string, title: string) => ({
		kind: 'song', mbid, title, artist: 'Test artist', album: 'Fresh album',
		cover_url: 'https://coverartarchive.org/release-group/x/front-250', listen_count: 7
	});
	const reply = server('POST', 'rpc/save_catalog_items', {
		items: [item(kept, `Permanent ${TOK}`), item(renewed, `Renewed ${TOK}`), item(fresh, `Fresh ${TOK}`)]
	});
	assert.ok([200, 204].includes(reply.status), JSON.stringify(reply));
	const rows = sql(
		`select mbid, album, listen_count, expires_at, (expires_at > now() + interval '29 days')::text as month
		from public.catalog_items where mbid in ('${kept}', '${renewed}', '${expired}', '${fresh}')`
	);
	const by = (id: string) => rows.find((r) => r.mbid === id);
	assert.equal(by(kept)?.expires_at, null);
	assert.equal(by(renewed)?.month, 'true');
	assert.equal(by(fresh)?.month, 'true');
	assert.equal(Number(by(fresh)?.listen_count), 7);
	assert.equal(by(fresh)?.album, 'Fresh album');
	assert.equal(by(expired), undefined);
});

test('expired rows are hidden from reads and from search', async () => {
	const t = token();
	const [live, gone] = addItems(
		{ title: `Live ${t}` },
		{ title: `Gone ${t}`, expires_at: '2001-01-01T00:00:00Z' }
	);
	for (const user of [null, alice]) {
		assert.equal((await call(user, 'GET', `catalog_items?mbid=eq.${live}`)).body.length, 1);
		assert.deepEqual((await call(user, 'GET', `catalog_items?mbid=eq.${gone}`)).body, []);
	}
	assert.deepEqual(titles(await find(t)), [`Live ${t}`]);
});

// S14a: matching and order.

test('every word must match the title or the artist, ignoring case and accents', async () => {
	const t = token();
	addItems(
		{ title: `Canción Ñandú ${t}`, artist: 'Beyoncé', listen_count: 5 },
		{ title: `Cancion plain ${t}`, artist: 'Someone', listen_count: 1 },
		{ title: `Other ${t}`, artist: 'Beyoncé', kind: 'album' }
	);
	assert.deepEqual(titles(await find(`CANCION nandu BEYONCE ${t}`)), [`Canción Ñandú ${t}`]);
	assert.deepEqual(titles(await find(`canción ${t}`)), [`Canción Ñandú ${t}`, `Cancion plain ${t}`]);
	assert.deepEqual(titles(await find(`beyonce ${t}`, 'album')), [`Other ${t}`]);
	assert.deepEqual(await find(`canción missingword ${t}`), []);
});

test('close spellings are tried when nothing matches exactly', async () => {
	const t = token();
	addItems({ title: `${t} Lights`, artist: 'The Weeknd' });
	const typo = t.slice(0, 5) + (t[5] === 'q' ? 'w' : 'q') + t.slice(6);
	assert.deepEqual(titles(await find(`${typo} weeknd`)), [`${t} Lights`]);
});

test('reviewed works come first, then the most listened', async () => {
	const t = token();
	const [, , reviewed] = addItems(
		{ title: `Loud ${t}`, listen_count: 1000 },
		{ title: `Quiet ${t}`, listen_count: 10 },
		{ title: `Reviewed ${t}`, listen_count: 1 }
	);
	assert.deepEqual(titles(await find(t)), [`Loud ${t}`, `Quiet ${t}`, `Reviewed ${t}`]);
	const [work] = sql(
		`insert into public.works (kind, title, artist, artist_slug, slug, mbid)
		values ('song', ${quote(`Reviewed ${t}`)}, 'Test artist', 'test-artist', 'reviewed', '${reviewed}') returning id`
	);
	// A work without reviews does not move up.
	assert.deepEqual(titles(await find(t)), [`Loud ${t}`, `Quiet ${t}`, `Reviewed ${t}`]);
	const review = await call(alice, 'POST', 'reviews', { work_id: work.id, rating: 5, body: 'Great' });
	assert.equal(review.status, 201, JSON.stringify(review));
	const rows = await find(t, 'song', alice);
	assert.deepEqual(titles(rows), [`Reviewed ${t}`, `Loud ${t}`, `Quiet ${t}`]);
	assert.equal(rows[0].reviewed, true);
	assert.equal(rows[1].reviewed, false);
});

test('search returns review counts and average ratings; 0 and null without reviews', async () => {
	const t = token();
	const [rated, plain] = addItems({ title: `Rated ${t}`, listen_count: 1 }, { title: `Plain ${t}`, listen_count: 2 });
	const [work] = sql(
		`insert into public.works (kind, title, artist, artist_slug, slug, mbid)
		values ('song', ${quote(`Rated ${t}`)}, 'Test artist', 'test-artist', 'rated', '${rated}') returning id`
	);
	const bob = await signUp('catalog-bob');
	assert.equal((await call(bob, 'POST', 'profiles', { display_name: 'Bob' })).status, 201);
	for (const [user, rating] of [[alice, 5], [bob, 4]] as const) {
		const reply = await call(user, 'POST', 'reviews', { work_id: work.id, rating, body: 'Ok' });
		assert.equal(reply.status, 201, JSON.stringify(reply));
	}
	const rows = await find(t);
	assert.deepEqual(
		rows.map((r) => [r.mbid, r.reviewed, r.review_count, r.average_rating]),
		[[rated, true, 2, 4.5], [plain, false, 0, null]]
	);
});

test('a reviewed work with no catalog row is found too', async () => {
	const t = token();
	const id = randomUUID();
	mbids.push(id);
	const [work] = sql(
		`insert into public.works (kind, title, artist, artist_slug, slug, mbid)
		values ('album', ${quote(`Only work ${t}`)}, 'Test artist', 'test-artist', 'only', '${id}') returning id`
	);
	assert.deepEqual(await find(t, 'album'), []);
	const review = await call(alice, 'POST', 'reviews', { work_id: work.id, rating: 4, body: 'Fine' });
	assert.equal(review.status, 201, JSON.stringify(review));
	const rows = await find(t, 'album');
	assert.deepEqual(titles(rows), [`Only work ${t}`]);
	assert.equal(rows[0].mbid, id);
});

test('%, _ and quotes in the query are plain characters', async () => {
	const t = token();
	addItems(
		{ title: `100% ${t}` },
		{ title: `100x ${t}` },
		{ title: `a_b ${t}` },
		{ title: `axb ${t}` },
		{ title: `Don't Stop ${t}` },
		{ title: `Back\\slash ${t}` }
	);
	assert.deepEqual(titles(await find(`100% ${t}`)), [`100% ${t}`]);
	assert.deepEqual(titles(await find(`a_b ${t}`)), [`a_b ${t}`]);
	assert.deepEqual(titles(await find(`don't ${t}`)), [`Don't Stop ${t}`]);
	assert.deepEqual(titles(await find(`don’t ${t}`)), [`Don't Stop ${t}`]);
	assert.deepEqual(titles(await find(`back\\slash ${t}`)), [`Back\\slash ${t}`]);
	assert.deepEqual(await find(`'); drop table public.catalog_items; -- ${t}`), []);
	assert.deepEqual(await find(`" or 1=1 ${t}`), []);
	assert.ok(Number(sql('select count(*) as n from public.catalog_items')[0].n) > 0);
});

test('the kind must be song or album, and the result size is bounded', async () => {
	const reply = await call(null, 'POST', 'rpc/search_catalog', { q: TOK, search_kind: 'artist', max_results: 25 });
	assert.ok(reply.status >= 400, JSON.stringify(reply));
	const t = token();
	addItems(...Array.from({ length: 30 }, (_, i) => ({ title: `Many ${i} ${t}`, listen_count: i })));
	const big = await call(null, 'POST', 'rpc/search_catalog', { q: t, search_kind: 'song', max_results: 1000 });
	assert.equal(big.body.length, 25);
	assert.equal(big.body[0].title, `Many 29 ${t}`);
});

// S15d: the starting catalog answers the famous searches (skipped before the seed is loaded).

test('the starting catalog answers the famous searches', async (t) => {
	const mine = mbids.map((id) => `'${id}'`).join(', ') || "'00000000-0000-0000-0000-000000000000'";
	const seeded = Number(
		sql(`select count(*) as n from public.catalog_items where expires_at is null and mbid not in (${mine})`)[0].n
	);
	if (seeded === 0) return t.skip('seed not loaded');
	const first = async (q: string, kind: string) => (await find(q, kind))[0]?.artist;
	assert.equal(await first('thriller', 'song'), 'Michael Jackson');
	assert.equal(await first('thriller', 'album'), 'Michael Jackson');
	assert.equal(await first('yesterday', 'song'), 'The Beatles');
	assert.equal(await first('blinding lights', 'song'), 'The Weeknd');
});
