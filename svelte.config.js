import adapter from '@aws-amplifygen3/adapter-sveltekit';

/** @type {import('@sveltejs/kit').Config} */
export default {
	compilerOptions: {
		runes: true
	},

	kit: {
		adapter: adapter()
	}
};
