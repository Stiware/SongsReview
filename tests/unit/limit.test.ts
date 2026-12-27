// The limit of MusicBrainz lookups per visitor (S24). Run with `pnpm run test:unit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLimiter, visitorKey } from '../../src/lib/server/limit.ts';

test('a visitor gets so many lookups per window, and others are not affected', () => {
	let now = 0;
	const limiter = createLimiter({ max: 3, windowMs: 1000, now: () => now });
	assert.deepEqual([1, 2, 3, 4].map(() => limiter.allow('a')), [true, true, true, false]);
	assert.equal(limiter.allow('b'), true);
	now = 1000;
	assert.equal(limiter.allow('a'), true, 'the oldest ones leave the window');
});

test('refused lookups do not make the wait longer, and memory stays bounded', () => {
	let now = 0;
	const limiter = createLimiter({ max: 1, windowMs: 1000, now: () => now, maxVisitors: 2 });
	assert.equal(limiter.allow('a'), true);
	for (now = 100; now < 1000; now += 100) assert.equal(limiter.allow('a'), false);
	now = 1000;
	assert.equal(limiter.allow('a'), true);
	for (const v of ['b', 'c', 'd']) limiter.allow(v);
	assert.ok(limiter.size() <= 2);
});

test('a visitor is their account, or the address CloudFront saw, never what they claim', () => {
	const at = (address: string) => new Headers({ 'cloudfront-viewer-address': address, 'x-forwarded-for': '6.6.6.6' });
	const address = () => '10.0.0.1';
	assert.equal(visitorKey({ userId: 'u1', headers: at('2.2.2.2:443'), address }), 'user:u1');
	assert.equal(visitorKey({ userId: null, headers: at('2.2.2.2:51234'), address }), 'ip:2.2.2.2', 'the port changes');
	assert.equal(visitorKey({ userId: null, headers: at('2001:db8:1:2:aaaa:bbbb:cccc:dddd:443'), address }), 'ip:2001:db8:1:2');
	assert.equal(visitorKey({ userId: null, headers: new Headers({ 'x-forwarded-for': '6.6.6.6' }), address }), 'ip:10.0.0.1');
});

test('the connection address is only read when nothing else names the visitor, and may be unknown', () => {
	const broken = () => {
		throw new Error('no address');
	};
	const known = new Headers({ 'cloudfront-viewer-address': '2.2.2.2:443' });
	assert.equal(visitorKey({ userId: null, headers: known, address: broken }), 'ip:2.2.2.2');
	assert.equal(visitorKey({ userId: null, headers: new Headers(), address: broken }), 'ip:unknown');
});
