// How many MusicBrainz lookups one visitor may start (S24). MusicBrainz answers one request per
// second for the whole site, so one visitor must not keep the queue full. The count lives in the
// database (`start_lookup`), shared by every copy of the server; the one in memory here is for
// when the database does not answer. Pure, so `node --test` can load it.

export interface LimiterDeps {
	max: number;
	windowMs: number;
	now?: () => number;
	maxVisitors?: number;
}

export function createLimiter({ max, windowMs, now = Date.now, maxVisitors = 10_000 }: LimiterDeps) {
	const starts = new Map<string, number[]>();

	/** Whether this visitor may start one more lookup now; counts it when so. */
	function allow(visitor: string): boolean {
		const t = now();
		const recent = (starts.get(visitor) ?? []).filter((at) => t - at < windowMs);
		const allowed = recent.length < max;
		if (allowed) recent.push(t);
		// Put back last, so the visitors idle for longest are forgotten first.
		starts.delete(visitor);
		starts.set(visitor, recent);
		while (starts.size > maxVisitors) starts.delete(starts.keys().next().value as string);
		return allowed;
	}

	return { allow, size: () => starts.size };
}

/**
 * Who is asking: the account, or the visitor's address in `cloudfront-viewer-address`
 * ("address:port"), which CloudFront writes itself. `x-forwarded-for` is not used: visitors can
 * write its start, and its end holds proxies that change with every request. A home has a whole
 * IPv6 /64 to itself, so only that part counts. Without the header (development), the
 * connection's address.
 */
export function visitorKey(from: { userId: string | null; headers: Headers; address: () => string }): string {
	if (from.userId) return `user:${from.userId}`;
	const viewer = (from.headers.get('cloudfront-viewer-address') ?? '').trim().replace(/:\d+$/, '');
	if (viewer) return `ip:${viewer.includes(':') ? viewer.split(':').slice(0, 4).join(':') : viewer}`;
	try {
		return `ip:${from.address()}`;
	} catch {
		return 'ip:unknown';
	}
}
