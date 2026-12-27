// The server's view of the session (S18b, S18c, S18d), with stubbed auth and database:
// no network. Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	AUTH_TIMEOUT_MS,
	PROFILE_RETRY_MS,
	createProfileKeeper,
	latestReviewDate,
	readUser,
	type AuthReader
} from '../../src/lib/server/session.ts';

const session = (user: { id: string; name?: string; email?: string }) => ({
	data: { session: { access_token: 'jwt-1', user } },
	error: null
});

function reader(answer: () => Promise<unknown>): { make: () => AuthReader; calls: () => number } {
	let calls = 0;
	return {
		make: () => ({
			getSession: async () => {
				calls++;
				return (await answer()) as Awaited<ReturnType<AuthReader['getSession']>>;
			}
		}),
		calls: () => calls
	};
}

test('waits at most 3 seconds for the auth server', () => {
	assert.equal(AUTH_TIMEOUT_MS, 3000);
});

test('a visitor without a session cookie is signed out, without asking the auth server', async () => {
	let made = 0;
	const out = await readUser(false, () => {
		made++;
		throw new Error('must not be called');
	});
	assert.equal(out, null);
	assert.equal(made, 0);
});

test('a live session gives the user id, display name and email, and the access token', async () => {
	const r = reader(async () => session({ id: 'u1', name: '  Ada Lovelace ', email: 'ada@example.com' }));
	assert.deepEqual(await readUser(true, r.make), {
		user: { id: 'u1', name: 'Ada Lovelace', email: 'ada@example.com' },
		accessToken: 'jwt-1'
	});
	assert.equal(r.calls(), 1);
});

test('a user without a name is called "Listener", and has no email field', async () => {
	const r = reader(async () => session({ id: 'u2' }));
	assert.deepEqual(await readUser(true, r.make), { user: { id: 'u2', name: 'Listener' }, accessToken: 'jwt-1' });
});

test('an ended or tampered session is signed out', async () => {
	const r = reader(async () => ({ data: { session: null }, error: null }));
	assert.equal(await readUser(true, r.make), null);
	const refused = reader(async () => ({ data: { session: null }, error: { status: 401, code: 'invalid' } }));
	assert.equal(await readUser(true, refused.make), null);
	const odd = reader(async () => ({ data: { session: { access_token: 'x', user: { id: '' } } }, error: null }));
	assert.equal(await readUser(true, odd.make), null);
});

test('a failing auth server means signed out, never an error', async () => {
	const throws = reader(async () => {
		throw new Error('connection refused');
	});
	assert.equal(await readUser(true, throws.make), null);
	assert.equal(
		await readUser(true, () => {
			throw new Error('bad config');
		}),
		null
	);
});

test('a slow auth server means signed out after the time limit', async () => {
	const never = reader(() => new Promise(() => {}));
	const started = Date.now();
	assert.equal(await readUser(true, never.make, 30), null);
	assert.ok(Date.now() - started < 1000);
});

// Profiles (S18c): created once, with the Google name; never overwritten.

function keeper(statuses: (number | Error)[]) {
	const inserts: { token: string; displayName: string }[] = [];
	const k = createProfileKeeper({
		async insert(token, displayName) {
			inserts.push({ token, displayName });
			const next = statuses.shift() ?? 201;
			if (next instanceof Error) throw next;
			return next;
		}
	});
	return { k, inserts };
}

test('the first sign-in creates the profile with the display name', async () => {
	const { k, inserts } = keeper([201]);
	await k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1');
	assert.deepEqual(inserts, [{ token: 'jwt-1', displayName: 'Ada' }]);
});

test('later page loads of the same user do not insert again', async () => {
	const { k, inserts } = keeper([201]);
	await k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1');
	await k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1');
	assert.equal(inserts.length, 1);
});

test('a profile that already exists (409) is fine and not tried again', async () => {
	const { k, inserts } = keeper([409]);
	await k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1');
	await k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1');
	assert.equal(inserts.length, 1);
});

test('two tabs at once send one insert and both finish without an error', async () => {
	const { k, inserts } = keeper([201]);
	await Promise.all([k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1'), k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1')]);
	assert.equal(inserts.length, 1);
});

test('a failed insert never throws, is logged, and is tried again after a pause', async () => {
	const inserts: string[] = [];
	const problems: unknown[] = [];
	const statuses = [new Error('down'), 500, 201];
	let now = 0;
	const k = createProfileKeeper({
		now: () => now,
		report: (status) => problems.push(status),
		async insert(token) {
			inserts.push(token);
			const next = statuses.shift() ?? 201;
			if (next instanceof Error) throw next;
			return next;
		}
	});
	const load = () => k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1');
	await load();
	await load();
	assert.equal(inserts.length, 1, 'no second try during the pause');
	for (let i = 0; i < 3; i++) {
		now += PROFILE_RETRY_MS;
		await load();
	}
	assert.equal(inserts.length, 3);
	assert.deepEqual(problems, [0, 500]);
});

test('a slow insert does not hold the page longer than the time limit', async () => {
	const k = createProfileKeeper({ insert: () => new Promise(() => {}), timeoutMs: 30 });
	const started = Date.now();
	await k.ensure({ id: 'u1', name: 'Ada' }, 'jwt-1');
	assert.ok(Date.now() - started < 1000);
});

// The latest review date (S18d), for the home (S16a).

test('the latest review date is read for the user', async () => {
	assert.deepEqual(await latestReviewDate(async () => '2026-12-27T10:00:00Z'), new Date('2026-12-27T10:00:00Z'));
	assert.equal(await latestReviewDate(async () => null), null);
});

test('a failing, slow or odd answer gives no date, so the home falls back to search first', async () => {
	assert.equal(
		await latestReviewDate(async () => {
			throw new Error('down');
		}),
		null
	);
	assert.equal(await latestReviewDate(async () => 'not a date'), null);
	const started = Date.now();
	assert.equal(await latestReviewDate(() => new Promise(() => {}), 30), null);
	assert.ok(Date.now() - started < 1000);
});
