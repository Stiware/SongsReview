// Most reviewed artists (S22b), read as a signed-out visitor.
// Needs `aws amplifygen3 local run`. Rows and users created here are deleted by key.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';

const cli = (...args: string[]) =>
	execFileSync('aws', ['amplifygen3', 'local', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const sql = (q: string): Record<string, unknown>[] => JSON.parse(cli('db', 'query', q, '--output', 'json'));
const api = cli('status', '--output', 'text', '--query', 'data.endpoint').trim();
const RUN = randomUUID().slice(0, 8);
const emails: string[] = [];

async function reviewer(name: string): Promise<string> {
	const email = `${name}-${RUN}@example.com`;
	const answer = await fetch(`${api}/auth/sign-up/email`, {
		method: 'POST',
		headers: { apikey: 'hpk_v1.local', 'content-type': 'application/json', origin: api },
		body: JSON.stringify({ email, password: randomUUID(), name })
	});
	assert.equal(answer.status, 200);
	emails.push(email);
	const { user } = await answer.json();
	sql(`insert into public.profiles (user_id, display_name) values ('${user.id}', '${name}') returning user_id`);
	return user.id;
}

after(() => {
	sql(`delete from public.works where artist like '%${RUN}%' returning id`);
	for (const email of emails) cli('backend', 'user', 'delete', '--email', email, '--yes');
});

test('artists come by number of reviews, songs and albums together, guests included', async () => {
	const [a, b] = [await reviewer('ana'), await reviewer('beto')];
	const work = (kind: string, artist: string) =>
		Number(
			sql(`insert into public.works (kind, title, artist, artist_slug, slug, mbid, cover_url) values
				('${kind}', 'T', '${artist}', public.slugify(public.main_artist('${artist}')), 't', '${randomUUID()}',
				 'https://example.com/${kind}.jpg') returning id`)[0].id
		);
	const song = work('song', `Uno ${RUN} feat. Alguien`);
	const album = work('album', `Uno ${RUN}`);
	const other = work('song', `Dos ${RUN}`);
	sql(`insert into public.reviews (user_id, work_id, rating, body) values
		('${a}', ${song}, 5, 'x'), ('${b}', ${song}, 4, 'x'), ('${a}', ${album}, 3, 'x'), ('${b}', ${other}, 5, 'x') returning id`);
	const answer = await fetch(`${api}/rest/rpc/reviewed_artists`, {
		method: 'POST',
		headers: { apikey: 'hpk_v1.local', 'content-type': 'application/json' },
		body: JSON.stringify({ max_results: 50 })
	});
	assert.equal(answer.status, 200);
	const mine = (await answer.json()).filter((r: { slug: string }) => r.slug.endsWith(RUN));
	assert.deepEqual(mine, [
		{ slug: `uno-${RUN}`, name: `Uno ${RUN}`, cover_url: 'https://example.com/album.jpg', review_count: 3, average_rating: 4 },
		{ slug: `dos-${RUN}`, name: `Dos ${RUN}`, cover_url: 'https://example.com/song.jpg', review_count: 1, average_rating: 5 }
	]);
});
