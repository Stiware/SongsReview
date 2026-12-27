// The rule of `Cover.svelte` (S19b), pure so `node --test` can load it.

/** Shows the image unless there is none or this same image already failed to load. */
export function showImage(src: string | null | undefined, failedSrc: string | null): boolean {
	return !!src && src !== failedSrc;
}
