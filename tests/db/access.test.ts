// Row access rules, checked through the Data API of the local stack.
// Needs `aws amplifygen3 local run`; run with `pnpm run test:db`.
// Every row and user created here is deleted by key at the end.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';

const KEY = 'hpk_v1.local';
const RUN = randomUUID().slice(0, 8);
const PASSWORD = randomUUID();
const MBID = randomUUID();

type Row = Record<string, unknown>;
type Reply = { status: number; body: any };
type User = { id: string; email: string; jwt: string };

let api: string;
let alice: User;
let bob: User;
let admin: User;
let song: number;
let album: number;
const emails: string[] = [];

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

async function call(user: User | null, method: string, path: string, body?: Row): Promise<Reply> {
	const response = await fetch(`${api}/rest/${path}`, {
		method,
		headers: {
			apikey: KEY,
			'content-type': 'application/json',
			prefer: 'return=representation',
			...(user && { authorization: `Bearer ${user.jwt}` })
		},
		body: body && JSON.stringify(body)
	});
	const text = await response.text();
	return { status: response.status, body: text ? JSON.parse(text) : null };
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

const review = (id: unknown) => sql(`select * from public.reviews where id = ${Number(id)}`)[0];

function assertDenied(reply: Reply) {
	assert.ok([401, 403].includes(reply.status), JSON.stringify(reply));
	assert.equal(reply.body.code, '42501');
}

before(async () => {
	api = cli('status', '--output', 'text', '--query', 'data.endpoint').trim();
	[alice, bob, admin] = [await signUp('alice'), await signUp('bob'), await signUp('admin')];
	const works = sql(
		`insert into public.works (kind, title, artist, artist_slug, slug, mbid) values
		('song', 'Test song', 'Test artist', 'test-artist', 'test-song', '${MBID}'),
		('album', 'Test album', 'Test artist', 'test-artist', 'test-album', '${MBID}')
		returning id, kind`
	);
	song = Number(works.find((w) => w.kind === 'song')?.id);
	album = Number(works.find((w) => w.kind === 'album')?.id);
	sql(`insert into public.admins (user_id) values ('${admin.id}') returning user_id`);
	for (const user of [alice, bob]) {
		const reply = await call(user, 'POST', 'profiles', { display_name: 'Tester' });
		assert.equal(reply.status, 201, JSON.stringify(reply));
		assert.equal(reply.body[0].user_id, user.id);
	}
});

after(() => {
	const cleanup = [
		() => sql(`delete from public.works where mbid = '${MBID}' returning id`),
		() => admin && sql(`delete from public.admins where user_id = '${admin.id}' returning user_id`),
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

async function withReview(user: User, work: number, run: (id: number) => Promise<void>) {
	const created = await call(user, 'POST', 'reviews', { work_id: work, rating: 4, body: 'Good' });
	assert.equal(created.status, 201, JSON.stringify(created));
	assert.equal(created.body[0].user_id, user.id);
	const id = created.body[0].id as number;
	try {
		await run(id);
	} finally {
		sql(`delete from public.reviews where id = ${Number(id)} returning id`);
	}
}

test('signed-out visitors read works, reviews and profiles, but not admins', async () => {
	await withReview(alice, song, async (id) => {
		assert.equal((await call(null, 'GET', `works?id=eq.${song}`)).body.length, 1);
		assert.equal((await call(null, 'GET', `reviews?id=eq.${id}`)).body.length, 1);
		assert.equal((await call(null, 'GET', `profiles?user_id=eq.${alice.id}`)).body.length, 1);
		assertDenied(await call(null, 'GET', 'admins'));
	});
});

test('signed-out visitors cannot write anything', async () => {
	await withReview(alice, song, async (id) => {
		const original = review(id);
		assertDenied(await call(null, 'POST', 'reviews', { work_id: album, rating: 1, body: 'x' }));
		assertDenied(await call(null, 'PATCH', `reviews?id=eq.${id}`, { rating: 1 }));
		assertDenied(await call(null, 'DELETE', `reviews?id=eq.${id}`));
		assertDenied(await call(null, 'POST', 'profiles', { display_name: 'x' }));
		assertDenied(await call(null, 'PATCH', `profiles?user_id=eq.${alice.id}`, { display_name: 'x' }));
		assertDenied(await call(null, 'PATCH', `works?id=eq.${song}`, { title: 'x' }));
		assertDenied(await call(null, 'DELETE', `works?id=eq.${song}`));
		assertDenied(await call(null, 'POST', 'admins', { user_id: alice.id }));
		assert.deepEqual(review(id), original);
	});
});

test('authors edit and delete their own review', async () => {
	await withReview(alice, song, async (id) => {
		const before = review(id);
		const edited = await call(alice, 'PATCH', `reviews?id=eq.${id}`, {
			rating: 5,
			body: 'Better',
			updated_at: '2001-01-01T00:00:00Z'
		});
		assert.equal(edited.status, 200, JSON.stringify(edited));
		assert.equal(edited.body[0].rating, 5);
		assert.equal(edited.body[0].body, 'Better');
		assert.ok(new Date(edited.body[0].updated_at) > new Date(String(before.updated_at)));
		assert.equal((await call(alice, 'DELETE', `reviews?id=eq.${id}`)).body.length, 1);
		assert.equal(review(id), undefined);
	});
});

test("a user cannot change, delete or impersonate another user's data", async () => {
	await withReview(alice, song, async (id) => {
		const original = review(id);
		assert.deepEqual((await call(bob, 'PATCH', `reviews?id=eq.${id}`, { rating: 1 })).body, []);
		assert.deepEqual((await call(bob, 'DELETE', `reviews?id=eq.${id}`)).body, []);
		assertDenied(
			await call(bob, 'POST', 'reviews', { user_id: alice.id, work_id: album, rating: 1, body: 'x' })
		);
		assert.deepEqual(review(id), original);
		const renamed = await call(bob, 'PATCH', `profiles?user_id=eq.${alice.id}`, { display_name: 'x' });
		assert.deepEqual(renamed.body, []);
		assert.equal(
			sql(`select display_name from public.profiles where user_id = '${alice.id}'`)[0].display_name,
			'Tester'
		);
		const own = await call(bob, 'PATCH', `profiles?user_id=eq.${bob.id}`, { display_name: 'Bobby' });
		assert.equal(own.body[0].display_name, 'Bobby');
	});
});

test('a review cannot move to another work or author', async () => {
	await withReview(alice, song, async (id) => {
		const original = review(id);
		assertDenied(await call(alice, 'PATCH', `reviews?id=eq.${id}`, { work_id: album }));
		assertDenied(await call(alice, 'PATCH', `reviews?id=eq.${id}`, { user_id: bob.id }));
		assertDenied(await call(alice, 'PATCH', `reviews?id=eq.${id}`, { created_at: '2001-01-01' }));
		assert.deepEqual(review(id), original);
	});
});

test('one review per user and work', async () => {
	await withReview(alice, song, async () => {
		const again = await call(alice, 'POST', 'reviews', { work_id: song, rating: 2, body: 'Again' });
		assert.equal(again.status, 409, JSON.stringify(again));
		await withReview(bob, song, async () => {});
		await withReview(alice, album, async () => {});
	});
});

test('ratings go from 1 to 5 and the text has 1 to 2000 characters', async () => {
	const rows = () => sql(`select id from public.reviews where user_id = '${alice.id}'`).length;
	for (const bad of [
		{ rating: 0, body: 'x' },
		{ rating: 6, body: 'x' },
		{ rating: 3, body: '   ' },
		{ rating: 3, body: '\n\t ' },
		{ rating: 3, body: '\u00a0\u200b\u3000' },
		{ rating: 3, body: 'x'.repeat(2001) }
	]) {
		const reply = await call(alice, 'POST', 'reviews', { work_id: song, ...bad });
		assert.ok(reply.status >= 400 && reply.status < 500, JSON.stringify(reply));
		assert.equal(rows(), 0);
	}
	for (const good of [{ rating: 1, body: 'x' }, { rating: 5, body: 'x'.repeat(2000) }]) {
		const reply = await call(alice, 'POST', 'reviews', { work_id: song, ...good });
		assert.equal(reply.status, 201, JSON.stringify(reply));
		await call(alice, 'DELETE', `reviews?id=eq.${reply.body[0].id}`);
	}
});

test('an admin deletes any review but cannot edit it', async () => {
	await withReview(alice, song, async (id) => {
		assert.deepEqual((await call(admin, 'PATCH', `reviews?id=eq.${id}`, { rating: 1 })).body, []);
		assert.equal(Number(review(id).rating), 4);
		assert.equal((await call(admin, 'DELETE', `reviews?id=eq.${id}`)).body.length, 1);
		assert.equal(review(id), undefined);
	});
});

test('users see only their own admins row and cannot add one', async () => {
	assert.deepEqual((await call(admin, 'GET', 'admins')).body, [{ user_id: admin.id }]);
	assert.deepEqual((await call(alice, 'GET', 'admins')).body, []);
	assertDenied(await call(alice, 'POST', 'admins', { user_id: alice.id }));
	assertDenied(await call(admin, 'DELETE', `admins?user_id=eq.${admin.id}`));
});

test('signed-in users, admins included, cannot write works', async () => {
	for (const user of [alice, admin]) {
		assertDenied(
			await call(user, 'POST', 'works', {
				kind: 'song', title: 'x', artist: 'x', artist_slug: 'x', slug: 'x', mbid: randomUUID()
			})
		);
		assertDenied(await call(user, 'PATCH', `works?id=eq.${song}`, { title: 'x' }));
		assertDenied(await call(user, 'DELETE', `works?id=eq.${song}`));
	}
});

test('the server role saves works, once per kind and MusicBrainz id', async () => {
	const serverMbid = randomUUID();
	const insert = (kind: string) =>
		execFileSync('curl', [
			'-s', '-o', '/dev/null', '-w', '%{http_code}', '-X', 'POST', `${api}/rest/works`,
			'--aws-sigv4', 'aws:amz:us-east-1:local', '--user', 'local:local',
			'-H', 'content-type: application/json',
			'-d', JSON.stringify({
				kind, title: 'Server', artist: 'x', artist_slug: 'x', slug: 'x', mbid: serverMbid
			})
		], { encoding: 'utf8' });
	try {
		assert.equal(insert('song'), '201');
		assert.equal(insert('song'), '409');
		assert.equal(insert('album'), '201');
	} finally {
		sql(`delete from public.works where mbid = '${serverMbid}' returning id`);
	}
});

test("upserts cannot take over another user's review, a work or an admin row", async () => {
	const upsert = async (user: User, path: string, body: Row) => {
		const response = await fetch(`${api}/rest/${path}`, {
			method: 'POST',
			headers: {
				apikey: KEY,
				'content-type': 'application/json',
				prefer: 'return=representation,resolution=merge-duplicates',
				authorization: `Bearer ${user.jwt}`
			},
			body: JSON.stringify(body)
		});
		return response.status;
	};
	await withReview(alice, song, async (id) => {
		const original = review(id);
		const change = { work_id: song, rating: 1, body: 'x' };
		assert.equal(
			await upsert(bob, 'reviews?on_conflict=user_id,work_id', { ...change, user_id: alice.id }),
			403
		);
		assert.equal(await upsert(bob, 'reviews?on_conflict=id', { ...change, id }), 400);
		assert.equal(
			await upsert(bob, 'works?on_conflict=kind,mbid', {
				kind: 'song', title: 'x', artist: 'x', artist_slug: 'x', slug: 'x', mbid: MBID
			}),
			403
		);
		assert.equal(await upsert(alice, 'admins?on_conflict=user_id', { user_id: alice.id }), 403);
		assert.deepEqual(review(id), original);
	});
});

test("unfiltered writes reach only the caller's rows", async () => {
	await withReview(alice, song, async (id) => {
		const original = review(id);
		await withReview(bob, song, async () => {
			assert.equal((await call(bob, 'PATCH', 'reviews', { rating: 2 })).body.length, 1);
			assert.equal((await call(bob, 'DELETE', 'reviews')).body.length, 1);
		});
		assert.deepEqual(review(id), original);
	});
});

test('embedded reads do not reach sign-in accounts or admins', async () => {
	for (const path of ['profiles?select=*,user(*)', 'profiles?select=*,users(email)', 'reviews?select=*,admins(*)']) {
		const reply = await call(alice, 'GET', path);
		assert.equal(reply.status, 400, JSON.stringify(reply));
		assert.ok(!JSON.stringify(reply.body).includes('@example.com'));
	}
});

test('profile names have 1 to 50 characters, not only blanks', async () => {
	const path = `profiles?user_id=eq.${alice.id}`;
	for (const bad of ['', ' \n\t', '\u00a0\u200b\ufeff', `x${' '.repeat(50)}`, 'x'.repeat(51)]) {
		const reply = await call(alice, 'PATCH', path, { display_name: bad });
		assert.ok(reply.status >= 400 && reply.status < 500, JSON.stringify(reply));
	}
	assert.equal((await call(alice, 'PATCH', path, { display_name: 'x'.repeat(50) })).status, 200);
});

test('text that shows nothing is refused in names and reviews; real names are not', async () => {
	const path = `profiles?user_id=eq.${alice.id}`;
	// Variation selectors, tags, annotation, musical and shorthand format characters, fillers.
	const invisible = ['\ufe0f', '\u{e0020}', '\u{e0100}', '\ufff9', '\u{1d173}', '\u{1bca0}', '\u180b', '\u200b\u3164', '\u2800'];
	for (const text of invisible) {
		const code = text.codePointAt(0)?.toString(16);
		const name = await call(alice, 'PATCH', path, { display_name: text });
		assert.equal(name.status, 400, `name ${code}: ${JSON.stringify(name)}`);
		const body = await call(alice, 'POST', 'reviews', { work_id: song, rating: 3, body: text });
		assert.equal(body.status, 400, `review ${code}: ${JSON.stringify(body)}`);
	}
	for (const name of ['José Ñandú', '김민수', '🎸 Rocker 🤘', '❤️', '!']) {
		assert.equal((await call(alice, 'PATCH', path, { display_name: name })).status, 200, name);
	}
});
