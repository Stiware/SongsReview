// The shared limit of lookups (S24): counted for every copy of the server, by the server only.
// Needs `aws amplifygen3 local run`. The rows created here are deleted by key.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { promisify } from 'node:util';

const cli = (...args: string[]) => execFileSync('aws', ['amplifygen3', 'local', ...args], { encoding: 'utf8' });
const api = cli('status', '--output', 'text', '--query', 'data.endpoint').trim();
const hash = () => createHash('sha256').update(randomUUID()).digest('hex');
const [ONE, OTHER] = [hash(), hash()];

async function start(visitor: string, max = 5): Promise<string> {
	const { stdout } = await promisify(execFile)('curl', [
		'-s', '-X', 'POST', `${api}/rest/rpc/start_lookup`, '--aws-sigv4', 'aws:amz:us-east-1:local', '--user', 'local:local',
		'-H', 'content-type: application/json', '-d', JSON.stringify({ visitor_hash: visitor, max_lookups: max })
	]);
	return stdout.trim();
}

after(() => {
	cli('db', 'query', `delete from public.lookup_counts where visitor in ('${ONE}', '${OTHER}') returning visitor`);
});

test('at most so many lookups a minute, also when they start at once', async () => {
	// Not across a change of minute.
	const left = 60_000 - (Date.now() % 60_000);
	if (left < 10_000) await new Promise((r) => setTimeout(r, left + 500));
	const answers = await Promise.all(Array.from({ length: 9 }, () => start(ONE)));
	assert.equal(answers.filter((a) => a === 'true').length, 5);
	assert.equal(answers.filter((a) => a === 'false').length, 4);
	assert.equal(await start(OTHER), 'true');
});

test('visitors can neither count nor read lookups', async () => {
	const headers = { apikey: 'hpk_v1.local', 'content-type': 'application/json' };
	const body = JSON.stringify({ visitor_hash: ONE, max_lookups: 1000 });
	assert.equal((await fetch(`${api}/rest/rpc/start_lookup`, { method: 'POST', headers, body })).status, 401);
	assert.equal((await fetch(`${api}/rest/lookup_counts`, { headers })).status, 401);
});
