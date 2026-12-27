// How many MusicBrainz lookups one visitor may start (S24). MusicBrainz answers one request per
// second for the whole site, so one visitor must not keep the queue full. Kept in memory: each
// server process counts on its own. Pure, so `node --test` can load it.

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
 * Who is asking: the account, or the last address in `x-forwarded-for`, which our own proxy
 * adds; a visitor can write the ones before it. Without the header, the connection's address.
 */
export function visitorKey(from: { userId: string | null; headers: Headers; address: () => string }): string {
	if (from.userId) return `user:${from.userId}`;
	const last = (from.headers.get('x-forwarded-for') ?? '').split(',').at(-1)?.trim();
	if (last) return `ip:${last}`;
	try {
		return `ip:${from.address()}`;
	} catch {
		return 'ip:unknown';
	}
}
