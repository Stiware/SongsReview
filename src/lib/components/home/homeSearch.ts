// Rules of the home search box (S19a), pure so `node --test` can load them.

export interface EnterState<T> {
	items: T[];
	/** The highlighted result, -1 for none. */
	active: number;
	/** The text the shown results answer. */
	answered: string;
	/** The text in the box now. */
	query: string;
	/** Whether the result list is on screen. */
	shown: boolean;
}

/**
 * The result Enter opens, or `null` to submit the search: only a highlighted result of a shown
 * list that answers the text in the box now, never one left from the previous text.
 */
export function enterTarget<T>(state: EnterState<T>): T | null {
	const { items, active, answered, query, shown } = state;
	if (!shown || answered !== query.trim()) return null;
	if (active < 0 || active >= items.length) return null;
	return items[active] ?? null;
}
