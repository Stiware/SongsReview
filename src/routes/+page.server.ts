import { dev } from '$app/environment';
import { chooseHome, type HomeView } from '$lib/home';
import { latestReviewOf } from '$lib/server/auth';
import { homeReviews } from '$lib/reviews.server';
import type { PageServerLoad } from './$types';

// The server picks the home (S16a), so the page never switches after loading.
export const load: PageServerLoad = async ({ url, locals }) => {
	// The signed-in user's latest review (S18d); signed out, or a failed read, is none.
	const latestReview = locals.user ? await latestReviewOf(locals.user.id) : null;

	// Development only: `/?home=journal` and `/?home=search` preview each page (S16b).
	const preview = dev ? url.searchParams.get('home') : null;
	const view: HomeView =
		preview === 'journal' || preview === 'search' ? preview : chooseHome(latestReview, new Date());

	// The latest 4 reviews by anyone, and the review of the day on the journal (S20e). Dates are
	// formatted on the server, once.
	const { latest, reviewOfTheDay, unavailable } = await homeReviews(view);
	return { view, reviews: latest, reviewOfTheDay, reviewsUnavailable: unavailable };
};
