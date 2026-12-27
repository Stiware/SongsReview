// Sign-in rules (S18a, S18c): safe return addresses, profile names and error texts.
// Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	AUTH_MESSAGES,
	FALLBACK_NAME,
	MAX_NAME_LENGTH,
	displayNameFor,
	initialOf,
	safeReturnPath,
	signInErrorMessage,
	signInHref
} from '../../src/lib/auth.ts';

test('paths of this site are kept, with their query and fragment', () => {
	assert.equal(safeReturnPath('/'), '/');
	assert.equal(safeReturnPath('/albums/thriller'), '/albums/thriller');
	assert.equal(safeReturnPath('/search?q=queen&more=1#top'), '/search?q=queen&more=1#top');
	assert.equal(safeReturnPath('/artists/sigur-r%C3%B3s'), '/artists/sigur-r%C3%B3s');
});

test('anything that could leave the site, or loop back to /auth, gives the home', () => {
	const refused = [
		undefined,
		null,
		42,
		'',
		'albums',
		'//evil.example',
		'//evil.example/path',
		'/\\evil.example',
		'/\\/evil.example',
		'\\\\evil.example',
		'https://evil.example/',
		'http:/evil.example',
		'javascript:alert(1)',
		'data:text/html,hi',
		' /albums',
		'/albums\n',
		'/al\tbums',
		'/albums\u0000',
		'/albums\u007f',
		'/albums\u0085',
		'/auth',
		'/auth/',
		'/auth?return=/albums',
		'/auth#x',
		'/auth/callback',
		`/${'a'.repeat(2048)}`
	];
	for (const value of refused) assert.equal(safeReturnPath(value), '/', JSON.stringify(value));
});

test('the sign-in link carries the page to return to, and leaves out the home', () => {
	assert.equal(signInHref('/'), '/auth');
	assert.equal(signInHref('/albums/thriller'), '/auth?return=%2Falbums%2Fthriller');
	assert.equal(signInHref('/search?q=a b&more=1'), '/auth?return=%2Fsearch%3Fq%3Da%2520b%26more%3D1');
	assert.equal(signInHref('//evil.example'), '/auth');
	assert.equal(signInHref('/auth?return=/x'), '/auth');
});

test('the profile name is the Google name, trimmed', () => {
	assert.equal(MAX_NAME_LENGTH, 50);
	assert.equal(FALLBACK_NAME, 'Listener');
	assert.equal(displayNameFor('Ada Lovelace'), 'Ada Lovelace');
	assert.equal(displayNameFor('  Ada  Lovelace \n'), 'Ada  Lovelace');
	assert.equal(displayNameFor('\u3000Ana\u00a0'), 'Ana');
});

test('a name longer than 50 characters keeps its first 50, counted as the database does', () => {
	assert.equal(displayNameFor('a'.repeat(51)), 'a'.repeat(50));
	assert.equal(displayNameFor('b'.repeat(50)), 'b'.repeat(50));
	// Code points, not UTF-16 units: 60 emoji keep 50 whole ones.
	const emoji = '🎵'.repeat(60);
	assert.equal(Array.from(displayNameFor(emoji)).length, 50);
	assert.equal(displayNameFor(emoji), '🎵'.repeat(50));
	// No trailing blank after the cut.
	assert.equal(displayNameFor(`${'c'.repeat(49)} d`), 'c'.repeat(49));
});

test('no name, or a blank one, gives "Listener"', () => {
	for (const value of [undefined, null, 7, '', '   ', '\t\n', '\u3000\u2003', '\u200b']) {
		assert.equal(displayNameFor(value), 'Listener', JSON.stringify(value));
	}
});

test('control characters never reach the profile name', () => {
	assert.equal(displayNameFor('Ada\u0000Love\u0007lace'), 'Ada Love lace');
	assert.equal(displayNameFor('\u0000'), 'Listener');
});

test('the header shows the first letter of the name', () => {
	assert.equal(initialOf('ada'), 'A');
	assert.equal(initialOf('  Émile'), 'É');
	assert.equal(initialOf('🎵 Fan'), '🎵');
	assert.equal(initialOf(''), 'L');
});

test('sign-in problems are explained in plain words', () => {
	assert.equal(signInErrorMessage(null), null);
	assert.equal(signInErrorMessage(''), null);
	assert.equal(signInErrorMessage('PROVIDER_NOT_FOUND'), AUTH_MESSAGES.notConfigured);
	assert.equal(signInErrorMessage('access_denied'), AUTH_MESSAGES.cancelled);
	assert.equal(signInErrorMessage('state_mismatch'), AUTH_MESSAGES.failed);
	assert.equal(signInErrorMessage('anything else'), AUTH_MESSAGES.failed);
	assert.equal(signInErrorMessage('x', 0), AUTH_MESSAGES.unreachable);
	assert.equal(AUTH_MESSAGES.notConfigured, 'Google sign-in is not set up yet. Please try again later.');
	assert.equal(AUTH_MESSAGES.cancelled, 'Sign-in was cancelled. You can try again whenever you like.');
	assert.equal(AUTH_MESSAGES.failed, 'Sign-in with Google did not work. Please try again.');
	assert.equal(AUTH_MESSAGES.unreachable, "We can't reach the sign-in server right now. Please try again in a moment.");
});

test('names made only of invisible filler characters give "Listener", as the database requires', () => {
	for (const c of ['\u034f', '\u115f', '\u1160', '\u17b4', '\u17b5', '\u2800', '\u3164', '\uffa0', '\ufe0f', '\u180b', '\u{e0100}']) {
		assert.equal(displayNameFor(c + c), 'Listener', String(c.codePointAt(0)?.toString(16)));
	}
	assert.equal(displayNameFor('아이유'), '아이유');
});
