import { dev } from '$app/environment';
import { chooseHome, pickReviewOfTheDay, type HomeReview, type HomeView } from '$lib/home';
import { latestReviewOf } from '$lib/server/auth';
import { getRelativeTime, reviews, songs } from '$lib/stores/mockData';
import type { PageServerLoad } from './$types';

// The server picks the home (S16a), so the page never switches after loading.
export const load: PageServerLoad = async ({ url, locals }) => {
	// The signed-in user's latest review (S18d); signed out, or a failed read, is none.
	const latestReview = locals.user ? await latestReviewOf(locals.user.id) : null;

	// Development only: `/?home=journal` and `/?home=search` preview each page (S16b).
	const preview = dev ? url.searchParams.get('home') : null;
	const view: HomeView =
		preview === 'journal' || preview === 'search' ? preview : chooseHome(latestReview, new Date());

	// Sample reviews until T5 (S16e), newest first. Dates are formatted here, once, so the
	// server and the browser render the same text.
	const list: HomeReview[] = [...reviews]
		.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
		.flatMap((review) => {
			const song = songs.find((s) => s.id === review.songId);
			if (!song) return [];
			const { id, title, artist, album, coverUrl } = song;
			return [
				{
					id: review.id,
					rating: review.rating,
					author: review.author,
					text: review.text,
					when: getRelativeTime(review.createdAt),
					song: { id, title, artist, album, coverUrl }
				}
			];
		});

	return { view, reviews: list, reviewOfTheDay: pickReviewOfTheDay(list) };
};
