import { defineConfig } from 'vitest/config'

export default defineConfig({
	test: {
		// Keeps git in tests off the developer's git config, such as signing, tag settings, and the editor.
		setupFiles: ['@repobuddy/vitest/setup/git'],
	},
})
