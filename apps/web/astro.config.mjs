// @ts-check
import starlight from '@astrojs/starlight'
import { defineConfig } from 'astro/config'

export default defineConfig({
	site: 'https://cyberuni.github.io',
	// A PR preview builds under /universal-plugin/pr-preview/pr-<n>/, passed in SITE_BASE by
	// repobuddy's pnpm-pages-preview workflow. The main deploy sets none.
	base: process.env.SITE_BASE ?? '/universal-plugin',
	integrations: [
		starlight({
			title: 'universal-plugin',
			routeMiddleware: './src/route-middleware.ts',
			description:
				'Universal AI agent plugin build tool — write once, build for Claude Code, Cursor, Codex, and Copilot CLI.',
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/cyberuni/universal-plugin' }],
			sidebar: [
				{
					label: 'Getting Started',
					items: [
						{ label: 'Introduction', slug: 'getting-started/introduction' },
						{ label: 'Installation', slug: 'getting-started/installation' },
					],
				},
				{
					label: 'Guides',
					items: [{ label: 'Development to release', slug: 'guides/development-to-release' }],
				},
				{
					label: 'Concepts',
					items: [
						{ label: 'Choosing a runner', slug: 'concepts/npx-and-upx' },
						{ label: 'Running your CLI from skills', slug: 'concepts/running-your-cli-from-skills' },
						{ label: 'Reference chain depth', slug: 'concepts/reference-chain-depth' },
					],
				},
				{
					label: 'Skills',
					items: [
						{ label: 'Overview', slug: 'skills/overview' },
						{ label: 'init-universal-plugin', slug: 'skills/init-universal-plugin' },
						{ label: 'doctor-universal-plugin', slug: 'skills/doctor-universal-plugin' },
						{ label: 'version', slug: 'skills/version' },
						{ label: 'build-plugin', slug: 'skills/build-plugin' },
						{ label: 'remove-plugin', slug: 'skills/remove-plugin' },
						{ label: 'marketplace', slug: 'skills/marketplace' },
						{ label: 'migrate-plugin', slug: 'skills/migrate-plugin' },
						{ label: 'publish-plugin', slug: 'skills/publish-plugin' },
						{ label: 'upgrade-plugin', slug: 'skills/upgrade-plugin' },
						{ label: 'adopt-upx', slug: 'skills/adopt-upx' },
					],
				},
				{
					label: 'CLI Reference',
					items: [
						{ label: 'Overview', slug: 'cli/overview' },
						{ label: 'plugin build', slug: 'cli/build' },
						{ label: 'plugin bundle', slug: 'cli/bundle' },
						{ label: 'plugin install', slug: 'cli/install' },
						{ label: 'plugin version', slug: 'cli/version' },
						{ label: 'Local marketplace', slug: 'cli/marketplace' },
						{ label: 'config', slug: 'cli/config' },
					],
				},
				{
					label: 'plugin.json Reference',
					items: [{ label: 'scripts', slug: 'reference/scripts' }],
				},
			],
		}),
	],
})
