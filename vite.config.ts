import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	// The Amplify adapter packs the server into one ES module bundle, and there the CommonJS
	// parts of the AWS request signer break ("Dynamic require", "SignatureV4 is not a
	// constructor"), so nothing privileged could be saved once deployed. Bundling them here,
	// before the adapter, turns them into plain modules. `pnpm run dev` never shows this: check
	// with `pnpm run test:build`.
	ssr: { noExternal: [/^@aws-amplifygen3\//, /^@aws-sdk\//, /^@aws-crypto\//, /^@smithy\//] },
	// The backend's URL and publishable key for the browser's sign-in client (`src/lib/backend.ts`).
	// Both are safe in browser code; nothing that grants service_role goes here.
	define: {
		'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
		'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '')
	}
});
