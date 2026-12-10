import { describe, expect, it } from 'vitest'

import { type CommandSource, joinPath, runsScriptCheck, uncheckedScriptsWarning } from './check-coverage.js'

const script = (base: string, text: string): CommandSource => ({
	file: base === '' ? 'package.json' : `${base}/package.json`,
	base,
	text,
	ci: false,
})
const workflow = (text: string): CommandSource => ({ file: '.github/workflows/ci.yml', base: '', text, ci: true })

describe('runsScriptCheck', () => {
	it('is false when nothing runs plugin build', () => {
		expect(runsScriptCheck([script('', 'vitest run'), workflow('run: pnpm test')], '')).toBe(false)
	})

	it('finds a check script in the plugin root package.json', () => {
		expect(runsScriptCheck([script('', 'universal-plugin plugin build --check')], '')).toBe(true)
	})

	it('finds a check script in the plugin package of a workspace', () => {
		expect(runsScriptCheck([script('packages/a', 'universal-plugin plugin build --check')], 'packages/a')).toBe(true)
	})

	it('finds a check script at the repository root that names the plugin with --root', () => {
		const sources = [script('', 'universal-plugin plugin build --check --root packages/a')]
		expect(runsScriptCheck(sources, 'packages/a')).toBe(true)
		expect(runsScriptCheck(sources, 'packages/b')).toBe(false)
	})

	it('does not count a sibling package that checks only itself', () => {
		expect(runsScriptCheck([script('packages/a', 'universal-plugin plugin build --check')], 'packages/b')).toBe(false)
	})

	it('does not count a package script that only builds', () => {
		expect(runsScriptCheck([script('', 'universal-plugin plugin build')], '')).toBe(false)
	})

	it('counts a workflow that builds, which a CI diff checks', () => {
		expect(runsScriptCheck([workflow('      - run: npx universal-plugin plugin build\n')], '')).toBe(true)
	})

	it('resolves a workflow --root from its working-directory', () => {
		const text = '      - working-directory: packages/a\n        run: node bin/cli.mjs plugin build --check --root .\n'
		expect(runsScriptCheck([workflow(text)], 'packages/a')).toBe(true)
	})

	it('resolves a script --root after cd or -C', () => {
		expect(runsScriptCheck([script('', 'cd packages/a && upx plugin build --check')], 'packages/a')).toBe(true)
		expect(runsScriptCheck([script('', 'pnpm -C packages/a exec upx plugin build --check')], 'packages/a')).toBe(true)
	})

	it('reads --root=<path> and quoted paths', () => {
		expect(runsScriptCheck([script('', 'upx plugin build --check --root=packages/a')], 'packages/a')).toBe(true)
		expect(runsScriptCheck([script('', 'upx plugin build --check --root "packages/a"')], 'packages/a')).toBe(true)
	})

	it('counts a --root it cannot resolve', () => {
		// biome-ignore lint/suspicious/noTemplateCurlyInString: a GitHub Actions expression, written literally
		expect(runsScriptCheck([workflow('run: upx plugin build --check --root ${{ matrix.dir }}')], 'packages/a')).toBe(
			true,
		)
	})

	it('ignores a commented-out workflow line', () => {
		expect(runsScriptCheck([workflow('  # `plugin build --check` runs elsewhere\n')], '')).toBe(false)
	})

	it('reads only the flags of its own shell command', () => {
		expect(runsScriptCheck([script('', 'upx plugin build && vitest --check')], '')).toBe(false)
	})
})

describe('uncheckedScriptsWarning', () => {
	it('names the package, the count and the script to add', () => {
		expect(
			uncheckedScriptsWarning({
				label: 'cyber-sdd-2',
				pluginPath: 'packages/cyber-sdd-2',
				count: 52,
				scriptName: 'check',
				command: 'universal-plugin plugin build --check --root packages/cyber-sdd-2',
				packageJson: '../../package.json',
			}),
		).toBe(
			'cyber-sdd-2 (packages/cyber-sdd-2) declares 52 compiled skill scripts, but no package.json script or CI workflow runs "plugin build --check" for it, so a changed source can ship with a stale script — add to the "scripts" of ../../package.json: "check": "universal-plugin plugin build --check --root packages/cyber-sdd-2"',
		)
	})
})

describe('joinPath', () => {
	it('normalizes', () => {
		expect(joinPath('', '.')).toBe('')
		expect(joinPath('packages/a', '.')).toBe('packages/a')
		expect(joinPath('packages/a', '../b/')).toBe('packages/b')
		expect(joinPath('', '../x')).toBe('../x')
	})
})
