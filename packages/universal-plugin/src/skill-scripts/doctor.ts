#!/usr/bin/env node
// Read-only diagnosis of a universal plugin. Emits one JSON object on stdout; never writes.
// Derivation itself is not re-implemented here — the shipped CLI's own build resolver is the source
// of truth for what each vendor gets, and this script only adds the filesystem facts it cannot see.
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'

import { locateRunnerCalls } from '../pin/pin.js'
import { runCli as runUniversalPlugin } from './cli-runner.js'

const UP_NAMESPACE = 'org.cyberuni.universal-plugin'
/** Fenced-block languages whose content is config a user copies, not a command an agent runs. */
const CONFIG_FENCES = new Set(['yaml', 'yml', 'json', 'jsonc', 'json5', 'toml'])

const argv = process.argv.slice(2)
const verbose = argv.includes('--verbose')
const rootFlag = argv.indexOf('--root')
const root = path.resolve(rootFlag === -1 ? process.cwd() : (argv[rootFlag + 1] ?? process.cwd()))
// A shared marketplace repository (e.g. cyberuni/cyberplace) is cloned separately from any plugin
// repo, so it is named explicitly rather than discovered — repeatable, one clone per flag.
const marketplaceRoots = argv.flatMap((arg, i) => (arg === '--marketplace-root' ? [argv[i + 1]] : [])).filter(Boolean)

interface Finding {
	code: string
	severity: string
	detail: string
	repair: string
}
const findings: Finding[] = []
/** semantic-release's version placeholder until its publish run stamps the real number. */
const UNSTAMPED_VERSION = '0.0.0-development'
/** The config files release-it reads, besides the `release-it` key of package.json. */
const RELEASE_IT_FILES = ['json', 'yaml', 'yml', 'toml', 'js', 'cjs', 'mjs', 'ts'].map((ext) => `.release-it.${ext}`)
const add = (code: string, severity: string, detail: string, repair: string) =>
	findings.push({ code, severity, detail, repair })

const readJson = (file: string) => {
	try {
		return JSON.parse(fs.readFileSync(file, 'utf8'))
	} catch {
		return null
	}
}
const VENDOR_MANIFESTS = ['.claude-plugin/plugin.json', '.cursor-plugin/plugin.json', '.codex-plugin/plugin.json']

const manifestPath = path.join(root, 'plugin.json')
const manifest = fs.existsSync(manifestPath) ? readJson(manifestPath) : null

if (manifest === null) {
	const orphans = VENDOR_MANIFESTS.filter((rel) => fs.existsSync(path.join(root, rel)))
	if (fs.existsSync(manifestPath)) {
		add('unparsable-manifest', 'critical', 'plugin.json is not valid JSON', 'fix the syntax error')
	} else if (orphans.length > 0) {
		add(
			'vendor-only',
			'high',
			`vendor manifests with no canonical manifest: ${orphans.join(', ')}`,
			'/universal-plugin:init-universal-plugin, adopt route',
		)
	} else {
		add(
			'no-manifest',
			'high',
			'no root plugin.json — this is not a plugin yet',
			'/universal-plugin:init-universal-plugin',
		)
	}
	report({ vendors: [] })
}

/** The canonical $schema is hosted on agent-plugins.org; a URL that merely mentions the name is not. */
function isAgentPluginsSchema(schema: unknown): boolean {
	if (typeof schema !== 'string') return false
	try {
		return new URL(schema).hostname === 'agent-plugins.org'
	} catch {
		return false
	}
}

const ext = manifest.extensions?.[UP_NAMESPACE] ?? null

// The universal-plugin CLI, as the project installed it (`pnpm exec`), else pinned to this skill's version. Every question the CLI can answer is asked
// of it rather than re-derived here, so this script cannot drift from the commands it diagnoses.
// The pin is the version `plugin build` embedded in this script; `plugin version` stamps it.
const runCli = (...args: string[]) => runUniversalPlugin(args)

// `packagePath` is the CLI's own config. It is asked of the CLI (`config get --key packagePath`), the
// same reader `plugin version` uses, so a plugin the CLI treats as
// npm-shipping is one this script treats the same way (issue #79). `undefined` means the CLI could not
// answer — too old to read the key — and every check that depends on it is skipped rather than guessed.
const packagePath = readPackagePath()
if (packagePath === undefined) {
	add(
		'package-path-unknown',
		'low',
		'the CLI could not report packagePath, so version-drift and unreleased-content were not checked',
		'upgrade universal-plugin',
	)
}
// A public package.json at the plugin root that publishes plugin.json ships the plugin through npm
// whether or not packagePath says so. Undeclared, `publish-plugin` reads the plugin as git-distributed
// and lists a git source (issue #261). The CLI infers it (`config get --infer`); a CLI too old to
// infer answers nothing, and the check is skipped.
const inferredPackagePath = packagePath === null ? readInferredPackagePath() : null
if (typeof inferredPackagePath === 'string') {
	add(
		'undeclared-package-path',
		'medium',
		'the plugin root holds a public package.json that publishes plugin.json, but .agents/universal-plugin.json declares no packagePath — publish-plugin and marketplace add treat the plugin as git-distributed',
		`declare "packagePath": "${inferredPackagePath}" in .agents/universal-plugin.json, or set "private": true if it is not published`,
	)
}
/** Where the npm package that ships this plugin lives, declared or inferred; `null` for none. */
const npmPackagePath = packagePath ?? inferredPackagePath ?? null
if (ext !== null && Object.hasOwn(ext, 'packagePath')) {
	add(
		'misplaced-package-path',
		'high',
		`plugin.json declares extensions["${UP_NAMESPACE}"].packagePath, which the CLI never reads${packagePath === null ? ' — this plugin is treated as not shipping to npm' : ''}`,
		'move packagePath to .agents/universal-plugin.json, relative to the plugin root',
	)
}
if (!isAgentPluginsSchema(manifest.$schema) || ext === null) {
	add(
		'legacy-manifest',
		'high',
		'root plugin.json carries no $schema on agent-plugins.org or no extensions block',
		'/universal-plugin:init-universal-plugin, adopt route',
	)
}

// Shadowing and leftovers. `.plugin/plugin.json` outranks root in Copilot CLI's search order.
if (fs.existsSync(path.join(root, '.plugin/plugin.json'))) {
	add(
		'shadowing-manifest',
		'high',
		'.plugin/plugin.json outranks root and is read instead of the canonical manifest',
		'/universal-plugin:remove-plugin',
	)
}
if (fs.existsSync(path.join(root, '.github/plugin/plugin.json'))) {
	add(
		'stale-github-plugin',
		'low',
		'.github/plugin/plugin.json is a leftover from an older build and is no longer generated',
		'/universal-plugin:remove-plugin',
	)
}

// Copilot CLI's spec mode reads its native components ONLY under com.github.copilot/ — declaring the
// canonical $schema moves them out of the plugin root (ADR-0015). A plugin that ships them at the
// root and has no namespace copy loads none of them on Copilot CLI, and nothing at runtime says so.
// Checked from the filesystem rather than from the build result, so it still fires on a repository
// whose build cannot run.
const COPILOT_NAMESPACE = 'com.github.copilot'
const declaredTargets = ext?.vendors ?? Object.keys(ext?.harnesses ?? {})
if (declaredTargets.includes('copilot-cli')) {
	const nsDir = path.join(root, COPILOT_NAMESPACE)
	const declaredPaths = (value: any, fallback: string | null): string[] => {
		if (value === undefined) return fallback === null ? [] : [fallback]
		if (typeof value === 'string') return [value]
		if (Array.isArray(value)) return value.filter((entry: unknown): entry is string => typeof entry === 'string')
		if (value && Array.isArray(value.paths))
			return value.paths.filter((entry: unknown): entry is string => typeof entry === 'string')
		return []
	}
	const hasContent = (rel: string) => {
		const abs = path.join(root, rel)
		return fs.existsSync(abs) && fs.statSync(abs).isDirectory() && fs.readdirSync(abs).length > 0
	}
	const missing = []
	// The same defaults the build derives from. Passing null here would make the check fire only for a
	// manifest that names the path — and the manifest that names none is the common one.
	for (const [kind, defaultPath] of [
		['agents', './agents/'],
		['commands', './commands/'],
		['rules', './rules/'],
	]) {
		const roots = declaredPaths(ext?.[kind], defaultPath)
		if (roots.some(hasContent) && !hasContent(path.join(COPILOT_NAMESPACE, kind))) missing.push(kind)
	}
	// hooks is a single file, declared as a path or inline in the manifest, and carries a default the
	// manifest need not declare at all.
	const inlineHooks = ext?.hooks !== null && typeof ext?.hooks === 'object' && 'hooks' in ext.hooks
	const hookSources = inlineHooks ? [] : declaredPaths(ext?.hooks, './hooks/hooks.json')
	const hasHooks = inlineHooks || hookSources.some((rel: string) => fs.existsSync(path.join(root, rel)))
	if (hasHooks && !fs.existsSync(path.join(nsDir, 'hooks', 'hooks.json'))) missing.push('hooks')
	const lspSources = declaredPaths(ext?.lspServers, null)
	if (
		lspSources.some((rel: string) => fs.existsSync(path.join(root, rel))) &&
		!fs.existsSync(path.join(nsDir, 'lsp.json'))
	) {
		missing.push('lspServers')
	}
	if (missing.length > 0) {
		add(
			'copilot-root-components',
			'high',
			`${missing.join(', ')} sit at the plugin root with no copy under ${COPILOT_NAMESPACE}/ — Copilot CLI reads them only from there once the canonical $schema is declared, so it loads none of them`,
			'universal-plugin plugin build',
		)
	}
}

// Ask the shipped CLI what it would write, without writing it.
const cli = runCli('plugin', 'build', '--dry-run', '--format', 'json', '--root', root)

const vendors = []
const build = readJson_stdout(cli.stdout)

if (build === null) {
	const stderr = (cli.stderr ?? '').trim()
	if (/required when targeting codex/.test(stderr)) {
		add(
			'codex-fields-missing',
			'high',
			'codex is targeted without version or description — the build writes nothing at all, for any vendor',
			'add both to the canonical top level',
		)
	} else if (findings.some((f) => f.code === 'legacy-manifest' || f.code === 'shadowing-manifest')) {
		// The build stops rather than reporting a definitive empty state when the layout explains the
		// empty result (issue #61). That is still the no-vendors diagnosis — the layout findings above
		// name the signals, and this names the consequence. Keyed on those findings rather than on the
		// build's message, so the two never have to agree on wording.
		add(
			'no-vendors',
			'medium',
			'no vendor is declared — the project is on the pre-0.6 layout, so the build derives nothing and no runtime reads this plugin',
			'/universal-plugin:init-universal-plugin, adopt route',
		)
	} else {
		add(
			'build-failed',
			'high',
			stderr.split('\n')[0] || 'plugin build could not resolve the manifest',
			'run plugin build to see the full error',
		)
	}
} else {
	for (const row of [...build.built, ...build.canonical, ...build.skipped, ...build.failed]) {
		const abs = path.join(root, row.path)
		const exists = fs.existsSync(abs)
		// Stale by content, as the build's own dry run compares it: a derived file that differs from
		// what the build would write. Modification times are not evidence — a checkout sets every file's
		// to the moment it was written, so plugin.json reads as newer than a derived file that is
		// current. A CLI too old to report `content` leaves staleness unchecked.
		// `canonical` means the vendor reads root plugin.json; no derived file is expected.
		const stale = row.status === 'built' && exists && row.content === 'stale'
		vendors.push({ vendor: row.vendor, path: row.path, status: row.status, exists, stale })

		if (row.status === 'built' && !exists) {
			add(
				'unbuilt',
				'high',
				`${row.vendor} is declared but ${row.path} does not exist — that runtime sees no plugin`,
				'universal-plugin plugin build',
			)
		}
		if (stale) {
			add(
				'stale',
				'medium',
				`${row.path} does not match what plugin build derives from plugin.json`,
				'universal-plugin plugin build',
			)
		}
	}
	// A compiled skill script whose source moved on (issue #177). One that differs only in its embedded
	// version is left to version-drift below, so one file is never reported twice.
	for (const row of build.scripts ?? []) {
		if (row.status !== 'stale' && row.status !== 'missing') continue
		add(
			'stale-script',
			'medium',
			row.status === 'missing'
				? `${row.path} is declared but not compiled from ${row.source}`
				: `${row.path} is behind its source ${row.source}`,
			'universal-plugin plugin build, then commit the compiled script',
		)
	}
	for (const warning of build.warnings ?? []) {
		if (/^Failed to compile /.test(warning)) {
			add('script-compile-failed', 'high', warning, 'fix the entry so every import resolves, then plugin build')
		} else if (/budget for a compiled skill script/.test(warning)) {
			add('script-over-budget', 'low', warning, 'have the skill call the installed CLI instead of compiling it in')
		} else if (/declares \d+ compiled skill scripts?, but no package\.json script or CI workflow runs/.test(warning)) {
			// Compiled scripts nothing keeps current (issue #334): the build names the script to add.
			add(
				'unchecked-scripts',
				'medium',
				warning,
				'add the check script the detail names (the one plugin init writes), or run plugin build --check in CI',
			)
		} else if (/(rejects|accepts) (an author|repository)/.test(warning)) {
			// A metadata form the spec allows and a runtime refuses (issue #260): the fix is in plugin.json.
			add(
				'unaccepted-metadata',
				'high',
				warning,
				'rewrite the field in plugin.json as the warning says, then plugin build',
			)
		} else if (/not delivered/.test(warning)) {
			add('undeliverable-override', 'medium', warning, '/universal-plugin:init-universal-plugin, update route')
		} else if (/No vendors declared/.test(warning)) {
			add(
				'no-vendors',
				'medium',
				'no vendor is declared — the build writes nothing, so no runtime reads this plugin',
				'/universal-plugin:init-universal-plugin, update route',
			)
		} else if (/has no "[^"]+" component/.test(warning)) {
			add(
				'unsupported-component',
				'low',
				warning,
				'declare the path under harnesses.<vendor> for the vendors that read it, or leave it — the build already drops it',
			)
		} else if (/outside the skill folder/.test(warning)) {
			add(
				'skill-link-escapes',
				'medium',
				warning,
				'copy the linked file into the skill and link it relatively, or link it by URL',
			)
		} else if (/^Unknown vendor/.test(warning)) {
			add('unknown-vendor', 'medium', warning, 'fix the vendor id in plugin.json')
		} else {
			add('build-warning', 'low', warning, 'read the warning and decide')
		}
	}
}

// Version drift across every file that carries the version: the authored pair, the derived vendor
// manifests, the repository catalogs, and the skill pins. The shipped CLI's `publish check-version`
// owns the comparison — the same command a repository runs in CI — so each file it names left behind
// is one finding here. A CLI too old to answer falls back to comparing the authored pair.
let packageMissing = false
if (typeof packagePath === 'string') {
	const pkg = readJson(path.join(root, packagePath, 'package.json'))
	if (pkg === null) {
		packageMissing = true
		add(
			'package-path-missing',
			'medium',
			`packagePath names ${packagePath}, which holds no readable package.json`,
			'fix packagePath, or create the package',
		)
	}
}
if (packagePath !== undefined && !packageMissing) {
	const check = readJson_stdout(runCli('publish', 'check-version', '--format', 'json', '--root', root).stdout)
	if (check !== null && Array.isArray(check.drifted)) {
		for (const file of check.drifted) {
			add(
				'version-drift',
				'high',
				`${file.path} is ${file.version ?? '(no version)'}, ${check.source} is ${check.expected}`,
				'/universal-plugin:version',
			)
		}
		// semantic-release's placeholder: the release has not stamped the place yet, which is not drift.
		for (const file of check.unstamped ?? []) {
			add(
				'unstamped',
				'low',
				`${file.path} holds ${UNSTAMPED_VERSION}, which the release replaces`,
				// biome-ignore lint/suspicious/noTemplateCurlyInString: semantic-release's own placeholder, written literally
				'semantic-release: run `plugin version ${nextRelease.version}` in prepareCmd and commit the stamped files back',
			)
		}
	} else if (typeof packagePath === 'string') {
		const pkg = readJson(path.join(root, packagePath, 'package.json'))
		if (manifest.version !== undefined && pkg.version !== UNSTAMPED_VERSION && pkg.version !== manifest.version) {
			add(
				'version-drift',
				'high',
				`plugin.json is ${manifest.version}, ${packagePath}/package.json is ${pkg.version}`,
				'/universal-plugin:version',
			)
		}
	}
}

// Content shipped since the version last moved (ADR-0010 §6). A runtime keys its plugin cache on the
// version, so anything committed after the commit that set the current one is invisible to a consumer
// who already installed the plugin. Read-only: the comparison is git's, and it is skipped wherever
// git cannot answer.
//
// Not run where the release picks the number. A plugin that ships to npm (`packagePath`) gets its
// version from the release, and so does a non-npm plugin a release tool versions (changesets,
// release-please, semantic-release, release-it). Content sitting ahead of the last released one is
// the normal state there, not a defect. Only the author-picks model can forget the bump (ADR-0010 §6).
if (manifest.version !== undefined && npmPackagePath === null && releaseTool() === null) {
	const introduced = commitThatSetVersion(manifest.version)
	if (introduced !== null) {
		const changed = git('diff', '--name-only', `${introduced}..HEAD`, '--', ...shippedPaths())
		const files = (changed ?? '').split('\n').filter(Boolean)
		if (files.length > 0) {
			const sample = files.slice(0, 3).join(', ')
			add(
				'unreleased-content',
				'medium',
				`${files.length} shipped file(s) changed since ${manifest.version} was set (${sample}${files.length > 3 ? ', …' : ''}) — a consumer keyed on that version never re-extracts them`,
				'/universal-plugin:version',
			)
		}
	}
}

// A shipped skill or agent that runs the plugin's own package through `npx`, `upx` or `pnpm exec`
// (#276, #284). The runner fetches or looks up code at call time and never matches a permission rule
// written for the command; a compiled per-command script in the skill is the plugin's own copy.
for (const finding of ownPackageRunnerFindings()) add(...finding)

// A plugin released with changesets but shipped to no npm package (#234). Changesets releases only
// a package, so the plugin root needs a private package.json; changesets tags a private package only
// with `privatePackages.tag`; and changesets/action makes the tag and GitHub release only when its
// workflow step names a publish script. Each gap fails silently: the Version Packages PR merges and
// no release is ever made.
for (const finding of changesetsReleaseFindings()) add(...finding)

// A plugin released with release-please and shipped to no npm package (#238). release-please bumps
// plugin.json through `extra-files`, but runs no command before its release commit, so the derived
// manifests, the catalogs, the skill pins and the compiled scripts stay on the old number unless a
// workflow restamps the release PR with `plugin version --from-manifest`.
for (const finding of releasePleaseReleaseFindings()) add(...finding)

// A plugin released with release-it (#237). release-it reads the current version from the latest git
// tag and commits and tags whatever the tree holds after its hooks run, so a config with no hook
// calling `plugin version` tags a release whose plugin.json and vendor manifests carry the old number.
for (const file of releaseItConfigsWithoutStamp()) {
	add(
		'release-it-no-stamp',
		'high',
		`${file} configures release-it, but no hook runs plugin version — the release is tagged with plugin.json and the vendor manifests still on the previous version`,
		'add "hooks": { "after:bump": "universal-plugin plugin version ${version}" } to the release-it config',
	)
}

// A plugin released with semantic-release. semantic-release decides the number inside its own run, so
// only an `@semantic-release/exec` `prepareCmd` running `plugin version` carries it into plugin.json
// and the derived files before `@semantic-release/git` commits them. A plugin that ships to no npm
// package must also not run `@semantic-release/npm`: with no package.json it fails the release
// (ENOPKG), and with one it still rewrites that file's version.
for (const finding of semanticReleaseFindings()) add(...finding)

// The marketplace catalogs a user installs from. They sit at the *repository* root, above a plugin in
// a monorepo, and each is read by its runtime at install time — a catalog whose shape that runtime
// refuses fails in the user's terminal, not here. The shipped CLI owns the rules; this only asks.
// A shared marketplace repository (--marketplace-root) is a separate clone this plugin's repo root
// cannot see, so it is checked the same way but reported with the clone's path attached.
const missingMarketplaceRoots = marketplaceRoots.filter((r) => !fs.existsSync(path.resolve(r)))
for (const r of missingMarketplaceRoots) {
	add(
		'marketplace-root-missing',
		'high',
		`--marketplace-root ${r} does not exist`,
		'clone the marketplace repository, or fix the path',
	)
}
const existingMarketplaceRoots = marketplaceRoots.filter((r) => fs.existsSync(path.resolve(r)))

for (const row of invalidCatalogs(existingMarketplaceRoots)) {
	const label = row.own ? row.path : `${row.catalogRoot}/${row.path}`
	add(
		'invalid-catalog',
		'high',
		`${label} is not a shape its runtime loads: ${row.issues.map((issue: { path: string; message: string }) => `${issue.path} ${issue.message}`).join('; ')}`,
		'/universal-plugin:marketplace',
	)
}

report({ vendors })

/** Every catalog the repository — and any explicitly named marketplace clone — carries that its
 *  runtime would refuse. Empty when there is nothing to read, when the CLI is too old to answer, or
 *  when every catalog is fine — a missing catalog is not a fault, and this reports no opinion on
 *  which ones a repository ought to carry. */
function invalidCatalogs(extraRoots: string[]) {
	const catalogRoot = repositoryRoot()
	const targets = [
		{ catalogRoot, own: true },
		...extraRoots.map((r: string) => ({ catalogRoot: path.resolve(r), own: false })),
	]
	return targets.flatMap(({ catalogRoot, own }) => {
		const result = runCli('marketplace', 'validate', '--format', 'json', '--root', catalogRoot)
		const rows = readJson_stdout(result.stdout)
		return Array.isArray(rows)
			? rows.filter((row) => row.status === 'invalid').map((row) => ({ ...row, catalogRoot, own }))
			: []
	})
}

/** Lines of shipped skill and agent Markdown that run this plugin's own package through `npx`, `upx`
 *  or `pnpm exec <bin>` (ADR-0022). A line in a skill folder that already has a forwarder for the
 *  package is `runner-beside-forwarder`: the forwarder replaces it. Any other is `own-package-runner`,
 *  whose repair is the forwarder to declare. One finding of each code per file, naming each line. */
function ownPackageRunnerFindings(): [string, string, string, string][] {
	const pkgRoot = path.join(root, npmPackagePath ?? '.')
	const pkg = readJson(path.join(pkgRoot, 'package.json'))
	const name = pkg?.name
	if (typeof name !== 'string' || name === '') return []
	const bins = packageBins(name, pkg?.bin)
	const unscoped = name.replace(/^@[^/]+\//, '')
	const bin = bins.find((b) => b === unscoped) ?? bins[0] ?? unscoped
	const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
	const words = '((?:[ \\t]+[a-z][\\w-]*)*)'
	const own = `${literal(name)}(?:@[^\\s\`'")]+)?(?![\\w./@-])${words}`
	// What follows a runner call's options when the call fetches the own package.
	const ownSpecifier = new RegExp(own, 'y')
	const runners = [
		// `-p` names the package as an option's value, so the call reader sees no package there.
		new RegExp(`\\bnpx\\s+(?:-{1,2}[\\w-]+\\s+)*(?:-p|--package)\\s+${own}`, 'g'),
		...bins.map((b) => new RegExp(`\\bpnpm\\s+exec\\s+${literal(b)}(?![\\w./@-])${words}`, 'g')),
	]
	/** The words after the own package, one entry for each call on `line` that runs it. */
	const commandsAfterOwnPackage = (line: string) => [
		...runners.flatMap((runner) => [...line.matchAll(runner)].map((match) => match[1])),
		...locateRunnerCalls(line).flatMap(({ runnerAt, specifierAt }) => {
			if (/\w/.test(line[runnerAt - 1] ?? '')) return []
			ownSpecifier.lastIndex = specifierAt
			const match = ownSpecifier.exec(line)
			return match ? [match[1]] : []
		}),
	]
	const forwarders = declaredForwarders(name, bins)

	const out: [string, string, string, string][] = []
	for (const file of ['skills', 'agents'].flatMap((dir) => markdownFiles(path.join(root, dir)))) {
		const rel = path.relative(root, file).split(path.sep).join('/')
		const skill = /^skills\/[^/]+\//.exec(rel)?.[0] ?? null
		const local = skill === null ? undefined : forwarders.find((f) => f.startsWith(skill))
		const lines: number[] = []
		// A runner inside a YAML, JSON or TOML fence is config the user copies (a CI workflow, a release
		// hook), where no forwarder runs; only a line the agent runs is read.
		let fence: string | null = null
		fs.readFileSync(file, 'utf8')
			.split('\n')
			.forEach((text, i) => {
				const marker = /^\s*(```+|~~~+)\s*([\w-]*)/.exec(text)
				if (marker) {
					fence = fence === null ? (marker[2] ?? '').toLowerCase() : null
					return
				}
				if (fence !== null && CONFIG_FENCES.has(fence)) return
				for (const command of commandsAfterOwnPackage(text)) {
					// A package named with no command after it is a mention in prose, not a run.
					if ((command ?? '').trim() === '') continue
					lines.push(i + 1)
				}
			})
		if (lines.length === 0) continue
		const at = [...new Set(lines.map((line) => `${rel}:${line}`))].join(', ')
		if (local === undefined) {
			const output = `${skill ?? 'skills/<skill>/'}scripts/${bin}.mjs`
			out.push([
				'own-package-runner',
				'low',
				`${at} runs this plugin's own package ${name} through a package runner, which in development runs the last release instead of your change, and fetches code at call time`,
				`declare the forwarder "${output}": { "forward": "${bin}" } under extensions["${UP_NAMESPACE}"].scripts, run plugin build, and call \`node <this skill's folder>/scripts/${bin}.mjs <args>\` instead — /universal-plugin:init-universal-plugin, add a CLI forwarder`,
			])
		} else {
			out.push([
				'runner-beside-forwarder',
				'low',
				`${at} runs this plugin's own package ${name} through a package runner, beside the forwarder ${local} for the same CLI`,
				`call \`node <this skill's folder>/${local.slice(skill?.length ?? 0)} <args>\` instead: the forwarder runs the checkout's CLI in development and the pinned release anywhere else`,
			])
		}
	}
	return out
}

/** The bin names a package.json declares: an object's keys, or the package's unscoped name for a
 *  string `bin`. */
function packageBins(name: string, bin: unknown): string[] {
	if (typeof bin === 'string') return [name.replace(/^@[^/]+\//, '')]
	if (typeof bin === 'object' && bin !== null && !Array.isArray(bin)) return Object.keys(bin)
	return []
}

/** The output paths of the declared forwarders to the plugin's own package: a `forward` entry naming
 *  one of its bins, with no other package or with the package itself. */
function declaredForwarders(name: string, bins: string[]): string[] {
	const scripts = ext?.scripts
	if (typeof scripts !== 'object' || scripts === null || Array.isArray(scripts)) return []
	return Object.entries(scripts).flatMap(([output, entry]) => {
		const { forward, package: pkg } = (entry ?? {}) as { forward?: unknown; package?: unknown }
		if (typeof forward !== 'string' || !bins.includes(forward)) return []
		if (pkg !== undefined && pkg !== name) return []
		return [output.replace(/^\.\//, '')]
	})
}

/** Every `.md` file under `dir`, skipping `node_modules`; empty when `dir` does not exist. */
function markdownFiles(dir: string): string[] {
	if (!fs.existsSync(dir)) return []
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const full = path.join(dir, entry.name)
		if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : markdownFiles(full)
		return entry.name.endsWith('.md') ? [full] : []
	})
}

/** The release-config gaps of a non-npm plugin in a changesets repository: no `packagePath`, and a
 *  plugin-root package.json that is absent or private. An npm-shipped plugin is not checked here —
 *  `changeset publish` there publishes to npm whatever the private-package settings say. */
function changesetsReleaseFindings(): [string, string, string, string][] {
	if (packagePath !== null) return []
	const repoRoot = repositoryRoot()
	const workspace = changesetsWorkspace(repoRoot)
	if (workspace === undefined) return []
	const pkg = readJson(path.join(root, 'package.json'))

	const out: [string, string, string, string][] = []
	if (pkg === null) {
		out.push([
			'changesets-no-package',
			'high',
			'the repository is released with changesets, but the plugin root has no package.json — changesets releases only a package, so changeset version and changeset publish fail',
			'/universal-plugin:init-universal-plugin — it writes a private package.json (name, "private": true, version)',
		])
	}
	const config = readJson(path.join(workspace, '.changeset', 'config.json'))
	const setting = config?.privatePackages
	const tags = typeof setting === 'object' && setting !== null && setting.version !== false && setting.tag === true
	if (!tags) {
		out.push([
			'changesets-private-untagged',
			'high',
			'.changeset/config.json does not set "privatePackages": { "version": true, "tag": true } — changeset publish creates no tag for a private package, so no release is made',
			'set "privatePackages": { "version": true, "tag": true } in .changeset/config.json',
		])
	}
	for (const workflow of changesetsWorkflowsWithoutPublish(repoRoot)) {
		out.push([
			'changesets-no-publish-script',
			'high',
			`${workflow} runs changesets/action with no publish script — after the Version Packages PR merges it does nothing, so no tag or release is made`,
			'add `publish-script: pnpm release` (changesets/action v1: `publish:`) to the changesets/action step, with a "release" script running changeset publish',
		])
	}
	return out
}

/** The directory holding `.changeset/` for a non-npm plugin a changesets repository releases: the
 *  plugin root or the repository root, with a plugin-root package.json that is absent or private.
 *  `undefined` when changesets does not release this plugin as a non-npm one. */
function changesetsWorkspace(repoRoot: string): string | undefined {
	const workspace = [root, repoRoot].find((dir) => fs.existsSync(path.join(dir, '.changeset')))
	if (workspace === undefined) return undefined
	const pkg = readJson(path.join(root, 'package.json'))
	return pkg !== null && pkg.private !== true ? undefined : workspace
}

/** The release tool that picks a non-npm plugin's next version, or `null` when the author picks it
 *  (ADR-0010 §6). Each tool moves the number at release time, from what accumulated since the last
 *  release: changesets from changeset files, release-please and semantic-release from commits,
 *  release-it from its prompt or increment argument. Config is looked for where each tool loads it:
 *  the plugin root and the repository root. */
function releaseTool(): string | null {
	const repoRoot = repositoryRoot()
	if (changesetsWorkspace(repoRoot) !== undefined) return 'changesets'
	const rpConfig = readJson(path.join(repoRoot, 'release-please-config.json'))
	if (rpConfig !== null && releasePleaseBumpsManifest(rpConfig, repoRoot)) return 'release-please'
	const dirs = [...new Set([root, repoRoot])]
	if (dirs.some((dir) => semanticReleaseConfig(dir) !== null)) return 'semantic-release'
	if (dirs.some((dir) => hasConfig(dir, RELEASE_IT_FILES, 'release-it'))) return 'release-it'
	return null
}

/** Whether `dir` holds one of the config files `files`, or a package.json carrying `key`. */
function hasConfig(dir: string, files: string[], key: string): boolean {
	if (files.some((file) => fs.existsSync(path.join(dir, file)))) return true
	const pkg = readJson(path.join(dir, 'package.json'))
	return pkg !== null && typeof pkg === 'object' && Object.hasOwn(pkg, key)
}

/** The release-please gap of a non-npm plugin: `release-please-config.json` bumps this plugin's
 *  plugin.json through `extra-files`, and no workflow runs `plugin version` to restamp the rest, or
 *  the restamp is pushed with the default `GITHUB_TOKEN` and so gets no checks. A plugin with `packagePath` is not checked: its number comes from the package, through
 *  `--from-package`. */
function releasePleaseReleaseFindings(): [string, string, string, string][] {
	if (packagePath !== null) return []
	const repoRoot = repositoryRoot()
	const config = readJson(path.join(repoRoot, 'release-please-config.json'))
	if (config === null || !releasePleaseBumpsManifest(config, repoRoot)) return []
	if (!workflowsMention(repoRoot, /plugin version|version\.mjs/)) {
		return [
			[
				'release-please-no-restamp',
				'high',
				'release-please-config.json bumps plugin.json through extra-files, but no workflow runs plugin version — the release PR leaves the vendor manifests, catalogs, skill pins and compiled scripts on the old version',
				'add a workflow step on the release PR branch that runs `universal-plugin plugin version --from-manifest` and pushes the stamped files (see the version skill)',
			],
		]
	}
	return restampWorkflowsWithoutCi(repoRoot).map((workflow) => [
		'release-please-restamp-no-ci',
		'medium',
		`${workflow} pushes the --from-manifest restamp with the default GITHUB_TOKEN — that push starts no workflow run, so the release PR's checks never run on its head commit and a required check blocks the merge`,
		'mint a GitHub App token with actions/create-github-app-token and pass it to release-please-action and actions/checkout as `token:` (see the version skill)',
	])
}

/** Workflow files that restamp with `--from-manifest`, push, and leave the push on the default
 *  `GITHUB_TOKEN`, which starts no workflow run. Read as text, so it clears a file on any sign of
 *  another credential: a GitHub App token, a deploy key, or a `token:` input that is not the default
 *  token. A workflow dispatch does not clear it: its checks do not count toward a required check. */
function restampWorkflowsWithoutCi(repoRoot: string): string[] {
	const startsCi = /create-github-app-token|ssh-key:|token:\s*\$\{\{(?!\s*(?:secrets\.GITHUB_TOKEN|github\.token)\b)/
	return workflowFiles(repoRoot)
		.filter(({ text }) => /--from-manifest/.test(text) && /git push/.test(text) && !startsCi.test(text))
		.map(({ file }) => file)
}

/** Whether a release-please config lists this plugin's plugin.json in `extra-files`. A package's own
 *  `extra-files` replaces the top-level default. A path is relative to the package path, or to the
 *  repository root with a leading `/`. */
function releasePleaseBumpsManifest(config: Record<string, unknown>, repoRoot: string): boolean {
	const target = path.join(root, 'plugin.json')
	const packages = (config.packages ?? {}) as Record<string, Record<string, unknown> | undefined>
	return Object.entries(packages).some(([packageDir, options]) => {
		const extra = options?.['extra-files'] ?? config['extra-files']
		if (!Array.isArray(extra)) return false
		return extra.some((entry) => {
			const file = typeof entry === 'string' ? entry : (entry as { path?: unknown } | null)?.path
			if (typeof file !== 'string') return false
			const resolved = file.startsWith('/') ? path.join(repoRoot, file) : path.join(repoRoot, packageDir, file)
			return resolved === target
		})
	})
}

/** The semantic-release wiring gaps, for the config at the plugin root and at the repository root.
 *  Each config is read as text, so a JavaScript config is checked only for what it names. A config
 *  that `extends` a shareable config is skipped: the wiring may live in the shared one. */
function semanticReleaseFindings(): [string, string, string, string][] {
	const repoRoot = repositoryRoot()
	return [...new Set([root, repoRoot])].flatMap((dir) => {
		const config = semanticReleaseConfig(dir)
		if (config === null || /\bextends\b/.test(config.text)) return []
		const label = path.relative(root, path.join(dir, config.file)) || config.file
		const out: [string, string, string, string][] = []
		const stamps = /\bprepareCmd\b['"]?\s*:\s*(?:[>|][-+]?\s*\n\s*)?[^,\n}]*(?:\bplugin\s+version\b|version\.mjs)/
		const stamp = stamps.exec(config.text)
		if (stamp !== null) out.push(...semanticReleaseCommitFindings(config, label, stamp.index))
		if (stamp === null) {
			out.push([
				'semantic-release-no-stamp',
				'high',
				`${label} configures semantic-release, but no @semantic-release/exec prepareCmd runs plugin version — the release is tagged with plugin.json, the vendor manifests and the catalogs still on the previous version`,
				// biome-ignore lint/suspicious/noTemplateCurlyInString: semantic-release's own placeholder, written literally
				'add ["@semantic-release/exec", { "prepareCmd": "universal-plugin plugin version ${nextRelease.version}" }] before @semantic-release/git — /universal-plugin:init-universal-plugin wires it',
			])
		}
		// No `plugins` key means semantic-release's default list, which includes @semantic-release/npm.
		const runsNpm = /@semantic-release\/npm(?![\w-])/.test(config.text) || !/\bplugins\b/.test(config.text)
		if (packagePath === null && runsNpm) {
			out.push([
				'semantic-release-npm-unshipped',
				'high',
				`${label} runs @semantic-release/npm, but the plugin ships to no npm package — with no package.json the release fails (ENOPKG), and with one it still rewrites that version`,
				'remove @semantic-release/npm from the plugins list (write the list out if the config relies on the defaults) — /universal-plugin:init-universal-plugin wires it',
			])
		}
		return out
	})
}

/** The commit-back gaps of a semantic-release config whose `prepareCmd` stamps at `stampAt`.
 *  semantic-release runs each plugin's `prepare` in `plugins` list order and tags the commit the
 *  last one leaves, so the stamped files reach the tag only when `@semantic-release/git` exists and
 *  comes after `@semantic-release/exec`. A `prepareCmd` that runs `git commit` itself also counts.
 *  The order is read only from a JSON or YAML config with no top-level `prepare` key: there the text
 *  order is the list order, while a JavaScript config may build the list from variables. */
function semanticReleaseCommitFindings(
	config: { file: string; text: string },
	label: string,
	stampAt: number,
): [string, string, string, string][] {
	const git = /['"]@semantic-release\/git['"]/.exec(config.text)
	if (git === null) {
		if (/\bgit\s+commit\b/.test(config.text)) return []
		const shipsToNpm = packagePath !== null
		return [
			[
				'semantic-release-no-commit',
				shipsToNpm ? 'medium' : 'high',
				`${label} stamps the version with @semantic-release/exec, but runs no @semantic-release/git to commit the stamped files — the release tag points at plugin.json, the vendor manifests and the catalogs still on the previous version${shipsToNpm ? ', so only the npm package carries the new number' : ''}`,
				'add ["@semantic-release/git", { "assets": [...] }] after @semantic-release/exec, with assets of plugin.json, the vendor manifests, the catalogs, skills/**, .plugin/pins.json and the mcp file — /universal-plugin:init-universal-plugin wires it',
			],
		]
	}
	const literal = config.file === 'package.json' || /^(?:\.config\/)?\.?releaserc(?:\.json|\.ya?ml)?$/.test(config.file)
	const overridesPrepare = /^\s*['"]?prepare['"]?\s*:/m.test(config.text)
	if (!literal || overridesPrepare || git.index > stampAt) return []
	return [
		[
			'semantic-release-git-before-exec',
			'high',
			`${label} lists @semantic-release/git before the @semantic-release/exec that stamps the version — plugins prepare in list order, so the release commit and tag carry plugin.json, the vendor manifests and the catalogs from before the stamp`,
			'move @semantic-release/exec above @semantic-release/git in the plugins list',
		],
	]
}

/** The semantic-release config semantic-release would read in `dir`, as text, or `null` when there
 *  is none. The search order is cosmiconfig 9's default for the module name `release`: the `release`
 *  key of package.json, then the files below. The first one found is the only one read. */
function semanticReleaseConfig(dir: string): { file: string; text: string } | null {
	const rc = ['', '.json', '.yaml', '.yml', '.js', '.ts', '.cjs', '.mjs']
	const files = [
		...rc.map((ext) => `.releaserc${ext}`),
		...rc.map((ext) => `.config/releaserc${ext}`),
		...['.js', '.ts', '.cjs', '.mjs'].map((ext) => `release.config${ext}`),
	]
	const fromPackage = readJson(path.join(dir, 'package.json'))?.release
	if (fromPackage !== undefined && fromPackage !== null) {
		return { file: 'package.json', text: JSON.stringify(fromPackage, null, 2) }
	}
	for (const file of files) {
		const abs = path.join(dir, file)
		if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return { file, text: fs.readFileSync(abs, 'utf8') }
	}
	return null
}

/** Whether any workflow file's text matches. */
function workflowsMention(repoRoot: string, pattern: RegExp): boolean {
	return workflowFiles(repoRoot).some(({ text }) => pattern.test(text))
}

/** The workflow files under `.github/workflows`, each with its path from the repository root and its text. */
function workflowFiles(repoRoot: string): { file: string; text: string }[] {
	const dir = path.join(repoRoot, '.github', 'workflows')
	if (!fs.existsSync(dir)) return []
	return fs
		.readdirSync(dir)
		.filter((file) => /\.ya?ml$/.test(file))
		.map((file) => ({ file: `.github/workflows/${file}`, text: fs.readFileSync(path.join(dir, file), 'utf8') }))
}

/** Workflow files that run changesets/action and give it no publish command. Read as text: a step
 *  names it as `publish-script:` (v2) or `publish:` (v1). */
function changesetsWorkflowsWithoutPublish(repoRoot: string): string[] {
	const dir = path.join(repoRoot, '.github', 'workflows')
	if (!fs.existsSync(dir)) return []
	return fs
		.readdirSync(dir)
		.filter((file) => /\.ya?ml$/.test(file))
		.filter((file) => {
			const text = fs.readFileSync(path.join(dir, file), 'utf8')
			return /uses:\s*['"]?changesets\/action@/.test(text) && !/^\s*(publish-script|publish)\s*:/m.test(text)
		})
		.map((file) => `.github/workflows/${file}`)
}

/** release-it configs, at the plugin root or the repository root, that never call `plugin version`.
 *  release-it reads `.release-it.{json,yaml,yml,toml,js,cjs,mjs,ts}` or the `release-it` key of
 *  package.json. Each is read as text, so the check is only that the stamp is named somewhere. */
function releaseItConfigsWithoutStamp(): string[] {
	const repoRoot = repositoryRoot()
	const stamps = (text: string) => /\bplugin\s+version\b/.test(text)
	return [...new Set([root, repoRoot])].flatMap((dir) => {
		const label = (file: string) => path.relative(root, path.join(dir, file)) || file
		const found = RELEASE_IT_FILES.filter((file) => fs.existsSync(path.join(dir, file)))
			.filter((file) => !stamps(fs.readFileSync(path.join(dir, file), 'utf8')))
			.map(label)
		const config = readJson(path.join(dir, 'package.json'))?.['release-it']
		if (config !== undefined && !stamps(JSON.stringify(config))) found.push(label('package.json'))
		return found
	})
}

/** The repository root, spelled the way `root` is, or `root` outside any repository. git prints the
 *  top level in its own spelling, which on Windows can differ from `root` (a long name for an 8.3
 *  short one), so paths built from the two would never compare equal. It is rebuilt from `root` and
 *  `--show-cdup`, and git's spelling kept only when that lands elsewhere (a symlinked `root`). */
function repositoryRoot(): string {
	const out = git('rev-parse', '--show-toplevel', '--show-cdup')
	if (out === null) return root
	const [top = '', cdup = ''] = out.split(/\r?\n/)
	if (top === '') return root
	const fromGit = path.resolve(top)
	const fromRoot = path.resolve(root, cdup)
	try {
		return fs.realpathSync.native(fromRoot) === fs.realpathSync.native(fromGit) ? fromRoot : fromGit
	} catch {
		return fromGit
	}
}

/** Runs git inside `root`, returning its stdout or `null` — a non-zero status, a missing git, and a
 *  directory outside any repository are all the same answer here: no history to read. */
function git(...args: string[]) {
	const result = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
	return result.status === 0 ? result.stdout.trim() : null
}

/** The commit that introduced the version the manifest carries now, walking `plugin.json`'s history
 *  newest-first until the version changes. `null` when there is no history, or when the newest
 *  committed manifest already disagrees — that version is uncommitted, so nothing shipped under it. */
function commitThatSetVersion(current: string) {
	const log = git('log', '--format=%H', '-100', '--', 'plugin.json')
	if (log === null || log === '') return null

	let introduced = null
	for (const sha of log.split('\n').filter(Boolean)) {
		const blob = git('show', `${sha}:./plugin.json`)
		if (blob === null) break
		let version: unknown
		try {
			version = JSON.parse(blob).version
		} catch {
			break
		}
		if (version !== current) break
		introduced = sha
	}
	return introduced
}

/** What a consumer installs, as pathspecs. The derived vendor manifests are deliberately absent —
 *  they only ever change because the canonical manifest did, and counting both would report one
 *  change twice. */
function shippedPaths() {
	const skills = typeof ext?.skills === 'string' ? ext.skills : './skills/'
	const paths = ['plugin.json', skills, 'agents', 'governances', 'references', 'mcp.json']
	return paths.filter((rel) => fs.existsSync(path.join(root, rel)))
}

function readJson_stdout(stdout: string) {
	if (!stdout) return null
	try {
		return JSON.parse(stdout)
	} catch {
		return null
	}
}

function report({ vendors }: { vendors: unknown[] }) {
	const result = {
		root,
		manifest: manifest === null ? null : { name: manifest.name ?? null, version: manifest.version ?? null },
		vendors,
		findings,
		ok: findings.length === 0,
	}
	process.stdout.write(`${JSON.stringify(result)}\n`)
	if (verbose) {
		process.stderr.write(result.ok ? 'no findings\n' : `${findings.length} finding(s)\n`)
		for (const f of findings) process.stderr.write(`  [${f.severity}] ${f.code}: ${f.detail}\n`)
	}
	process.exit(0)
}

/** Where the npm package that ships this plugin lives, relative to the plugin root, as the CLI reads
 *  it; `null` when the plugin ships to no package (the author-picks release model of ADR-0010 §2);
 *  `undefined` when the CLI could not answer. */
/** The packagePath the CLI infers from the plugin root's package.json; `undefined` when the CLI
 *  cannot answer `--infer`. */
function readInferredPackagePath() {
	const result = runCli('config', 'get', '--key', 'packagePath', '--infer', '--format', 'json', '--root', root)
	if (result.status !== 0) return undefined
	try {
		const inferred = JSON.parse(result.stdout)
		return typeof inferred === 'string' ? inferred : undefined
	} catch {
		return undefined
	}
}

function readPackagePath() {
	const result = runCli('config', 'get', '--key', 'packagePath', '--format', 'json', '--root', root)
	if (result.status !== 0) return undefined
	try {
		const declared = JSON.parse(result.stdout)
		return typeof declared === 'string' || declared === null ? declared : undefined
	} catch {
		return undefined
	}
}
