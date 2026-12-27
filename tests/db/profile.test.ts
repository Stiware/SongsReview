// Profile creation on first sign-in (S18c), through the Data API of the local stack with the
// user's own token, so row level security applies. Needs `aws amplifygen3 local run`; run with
// `pnpm run test:db`. The users created here are deleted at the end (their profiles go with them).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { createProfileKeeper } from '../../src/lib/server/session.ts';

const KEY = 'hpk_v1.local';
const RUN = randomUUID().slice(0, 8);
const PASSWORD = randomUUID();

type User = { id: string; email: string; jwt: string };

let api: string;
const emails: string[] = [];

function cli(...args: string[]): string {
	return execFileSync('aws', ['amplifygen3', 'local', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

// Runs as the table owner: read-back only.
function profileOf(id: string): Record<string, unknown>[] {
	return JSON.parse(
		cli('db', 'query', `select user_id, display_name from public.profiles where user_id = '${id.replace(/'/g, "''")}'`, '--output', 'json')
	);
}

async function signUp(name: string): Promise<User> {
	const email = `profile-${name}-${RUN}@example.com`;
	const headers = { apikey: KEY, 'content-type': 'application/json', origin: api };
	const created = await fetch(`${api}/auth/sign-up/email`, {
		method: 'POST',
		headers,
		body: JSON.stringify({ email, password: PASSWORD, name })
	});
	assert.equal(created.status, 200, await created.clone().text());
	emails.push(email);
	const session = await fetch(`${api}/auth/sign-in/email`, { method: 'POST', headers, body: JSON.stringify({ email, password: PASSWORD }) });
	assert.equal(session.status, 200, await session.clone().text());
	const cookie = session.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
	const { token: jwt } = await (await fetch(`${api}/auth/token`, { headers: { ...headers, cookie } })).json();
	const { user } = await session.json();
	return { id: user.id, email, jwt };
}

/** A keeper as the server builds it: one insert of the user's own row, as that user. */
function keeper() {
	return createProfileKeeper({
		async insert(token, displayName) {
			const db = createClient(api, KEY, { webTokenProvider: () => token });
			const { status } = await db.from('profiles').insert({ display_name: displayName });
			return status;
		}
	});
}

before(() => {
	api = cli('status', '--output', 'text', '--query', 'data.endpoint').trim();
});

after(() => {
	for (const email of emails) {
		try {
			cli('backend', 'user', 'delete', '--email', email, '--yes');
		} catch (error) {
			console.error('cleanup failed:', (error as Error).message);
		}
	}
});

test('the first sign-in creates the profile with the display name', async () => {
	const ada = await signUp('ada');
	assert.deepEqual(profileOf(ada.id), []);
	await keeper().ensure({ id: ada.id, name: 'Ada Lovelace' }, ada.jwt);
	assert.deepEqual(profileOf(ada.id), [{ user_id: ada.id, display_name: 'Ada Lovelace' }]);
});

test('two servers or tabs at once create one profile without an error', async () => {
	const bo = await signUp('bo');
	await Promise.all([
		keeper().ensure({ id: bo.id, name: 'Bo' }, bo.jwt),
		keeper().ensure({ id: bo.id, name: 'Bo' }, bo.jwt)
	]);
	assert.deepEqual(profileOf(bo.id), [{ user_id: bo.id, display_name: 'Bo' }]);
});

test('a later sign-in with another Google name does not overwrite the profile', async () => {
	const cy = await signUp('cy');
	await keeper().ensure({ id: cy.id, name: 'Cy' }, cy.jwt);
	await keeper().ensure({ id: cy.id, name: 'Cyrus Renamed' }, cy.jwt);
	assert.deepEqual(profileOf(cy.id), [{ user_id: cy.id, display_name: 'Cy' }]);
});

test('a 50-character name is accepted by the database as the server cuts it', async () => {
	const di = await signUp('di');
	const name = '🎵'.repeat(50);
	await keeper().ensure({ id: di.id, name }, di.jwt);
	assert.deepEqual(profileOf(di.id), [{ user_id: di.id, display_name: name }]);
});
