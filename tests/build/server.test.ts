// The built server, as Amplify runs it, writing to the local stack. Development never bundles
// the AWS request signer, so only this shows whether privileged writes work once deployed.
// Needs `pnpm run build` and `aws amplifygen3 local run`; run with `pnpm run test:build`.
// Rows and users created here are deleted by key.
import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';

const SITE = 'http://localhost:3000';
const KEY = 'hpk_v1.local';
const cli = (...args: string[]) =>
	execFileSync('aws', ['amplifygen3', 'local', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const sql = (q: string): Record<string, unknown>[] => JSON.parse(cli('db', 'query', q, '--output', 'json'));
const api = cli('status', '--output', 'text', '--query', 'data.endpoint').trim();
const MBID = randomUUID();
const email = `build-${MBID.slice(0, 8)}@example.com`;
let server: ChildProcess;
let log = '';

before(async () => {
	await assert.rejects(fetch(SITE), 'port 3000 must be free');
	server = spawn('node', ['index.js'], {
		cwd: new URL('../../.amplify/compute/default/', import.meta.url),
		env: { ...process.env, AMPLIFY_BACKEND_URL: api, AMPLIFY_BACKEND_PUBLISHABLE_KEY: KEY, AWS_REGION: 'us-east-1' }
	});
	server.stdout?.on('data', (d) => (log += d));
	server.stderr?.on('data', (d) => (log += d));
	for (let i = 0; i < 50 && !log.includes('listening'); i++) await new Promise((r) => setTimeout(r, 200));
	assert.match(log, /listening/);
	sql(`insert into public.catalog_items (kind, mbid, title, artist) values ('song', '${MBID}', 'Build probe', 'Build probe') returning id`);
});

after(() => {
	server?.kill();
	sql(`delete from public.works where mbid = '${MBID}' returning id`);
	sql(`delete from public.catalog_items where mbid = '${MBID}' returning id`);
	cli('backend', 'user', 'delete', '--email', email, '--yes');
});

test('a signed-in visitor writes a review, which saves its song with the privileged writer', async () => {
	const signUp = await fetch(`${api}/auth/sign-up/email`, {
		method: 'POST',
		headers: { apikey: KEY, 'content-type': 'application/json', origin: api },
		body: JSON.stringify({ email, password: randomUUID(), name: 'Build' })
	});
	assert.equal(signUp.status, 200);
	const cookie = signUp.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
	const answer = await fetch(`${SITE}/songs/${MBID}?/write`, {
		method: 'POST',
		redirect: 'manual',
		headers: { cookie, origin: SITE, accept: 'text/html' },
		body: new URLSearchParams({ rating: '4', body: 'Written through the built server' })
	});
	assert.equal(answer.status, 303, log);
	const saved = sql(`select w.title, r.rating from public.works w join public.reviews r on r.work_id = w.id where w.mbid = '${MBID}'`);
	assert.deepEqual(saved.map((r) => [r.title, Number(r.rating)]), [['Build probe', 4]]);
});
