import { popularAlbums } from '$lib/browse.server';
import { homeReviews } from '$lib/reviews.server';
import type { PageServerLoad } from './$types';

// One home for everyone (S16): the latest 4 reviews by anyone and the most listened albums nobody
// has reviewed yet. Each part fails on its own; dates are formatted on the server, once.
export const load: PageServerLoad = async () => {
	const [reviews, popular] = await Promise.all([homeReviews(), popularAlbums()]);
	return {
		reviews: reviews.latest,
		reviewsUnavailable: reviews.unavailable,
		popular: popular.albums,
		popularUnavailable: popular.unavailable
	};
};
