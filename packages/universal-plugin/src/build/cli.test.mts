import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

const bin = path.resolve('bin/universal-plugin.mjs')

let repo: string
let workspacePackage: string

// A pnpm monorepo with one workspace package that carries the plugin manifest — the shape from the
// bug report: `packages/pods` holds plugin.json, and the build runs from inside it.
beforeEach(() => {
	repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'universal-plugin-buildcli-')))
	workspacePackage = path.join(repo, 'packages', 'pods')
	fs.mkdirSync(workspacePackage, { recursive: true })
	fs.writeFileSync(path.join(repo, 'pnpm-workspace.yaml'), 'packages:\n  - "packages/*"\n')
	fs.writeFileSync(
		path.join(workspacePackage, 'plugin.json'),
		`${JSON.stringify(
			{
				name: 'pods',
				version: '1.0.0',
				description: 'a workspace plugin',
				extensions: { 'org.cyberuni.universal-plugin': { harnesses: { 'claude-code': {} } } },
			},
			null,
			'\t',
		)}\n`,
	)
})
afterEach(() => {
	fs.rmSync(repo, { recursive: true, force: true })
})

function build(...args: string[]) {
	return spawnSync('node', [bin, 'plugin', 'build', ...args], {
		cwd: workspacePackage,
		encoding: 'utf8',
		env: { ...process.env, NODE_NO_WARNINGS: '1' },
	})
}

const built = () => fs.existsSync(path.join(workspacePackage, '.claude-plugin/plugin.json'))

test('builds from a workspace package cwd with no --root', () => {
	const r = build()
	expect(r.stderr).not.toMatch(/No plugin.json found/)
	expect(r.status).toBe(0)
	expect(built()).toBe(true)
})

test('builds from a workspace package cwd with --root .', () => {
	const r = build('--root', '.')
	expect(r.stderr).not.toMatch(/No plugin.json found/)
	expect(r.status).toBe(0)
	expect(built()).toBe(true)
})

// The reported failure: the workspace-relative path was joined onto a cwd already inside it, so
// the build looked for <repo>/packages/pods/packages/pods/plugin.json.
test('does not double a workspace-relative --root given from inside that package', () => {
	const r = build('--root', 'packages/pods')
	expect(r.stderr).not.toMatch(/packages[/\\]pods[/\\]packages[/\\]pods/)
	expect(r.status).toBe(0)
	expect(built()).toBe(true)
})

test('reports the absolute directory it searched when the manifest is missing', () => {
	const empty = path.join(repo, 'packages', 'empty')
	fs.mkdirSync(empty, { recursive: true })
	const r = build('--root', path.relative(workspacePackage, empty))
	expect(r.status).toBe(1)
	expect(r.stderr).toContain(`No plugin.json found at ${empty}`)
})

// A build re-derives this plugin's entry in the repository catalogs the repository already carries,
// so the entry version follows the manifest instead of drifting (ADR-0010 §3).
test('refreshes the repository catalog entry and reports it', () => {
	spawnSync('git', ['-C', repo, 'init', '-q'])
	fs.mkdirSync(path.join(repo, '.claude-plugin'), { recursive: true })
	fs.writeFileSync(
		path.join(repo, '.claude-plugin', 'marketplace.json'),
		`${JSON.stringify(
			{
				name: 'pan-repo-local',
				owner: { name: 'pan' },
				plugins: [{ name: 'pods', source: './packages/pods', version: '0.1.0' }],
			},
			null,
			2,
		)}\n`,
	)

	const r = build('--json')
	expect(r.status).toBe(0)
	expect(JSON.parse(r.stdout).catalogs).toEqual([{ path: '.claude-plugin/marketplace.json', status: 'updated' }])
	const catalog = JSON.parse(fs.readFileSync(path.join(repo, '.claude-plugin', 'marketplace.json'), 'utf8'))
	expect(catalog.plugins[0]).toMatchObject({ name: 'pods', source: './packages/pods', version: '1.0.0' })
	expect(catalog.owner).toEqual({ name: 'pan' })
})

// Scenario: a build that refreshed a catalog names marketplace validate as the next step
test('a build that refreshed a catalog points at marketplace validate for that repository', () => {
	spawnSync('git', ['-C', repo, 'init', '-q'])
	fs.mkdirSync(path.join(repo, '.claude-plugin'), { recursive: true })
	fs.writeFileSync(
		path.join(repo, '.claude-plugin', 'marketplace.json'),
		`${JSON.stringify({ name: 'pan-repo-local', owner: { name: 'pan' }, plugins: [{ name: 'pods', source: './packages/pods' }] })}\n`,
	)

	const r = build()
	expect(r.status).toBe(0)
	const hint = r.stderr.trimEnd().split('\n').at(-1)
	expect(hint).toBe(`→ universal-plugin marketplace validate --root ${path.join('..', '..')}`)

	// The hint must run: an agent that follows it cannot land on `unknown command` (issue #80).
	const follow = spawnSync('node', [bin, 'marketplace', 'validate', '--root', path.join('..', '..')], {
		cwd: workspacePackage,
		encoding: 'utf8',
		env: { ...process.env, NODE_NO_WARNINGS: '1' },
	})
	expect(follow.stderr).not.toMatch(/unknown command/)
	expect(follow.status).toBe(0)
})

// Scenario: a successful build never names a command the CLI does not ship
test('a build with no catalog to refresh points at doctor, never plugin validate', () => {
	const r = build()
	expect(r.status).toBe(0)
	expect(r.stderr).not.toMatch(/plugin validate/)
	expect(r.stderr.trimEnd().split('\n').at(-1)).toMatch(/^→ \/universal-plugin:doctor-universal-plugin — /)
})

// ── issue #61: deriving nothing is reported by cause ──

function writeWorkspaceManifest(manifest: object) {
	fs.writeFileSync(path.join(workspacePackage, 'plugin.json'), `${JSON.stringify(manifest, null, '\t')}\n`)
}

// Scenario: the definitive empty state names doctor as the next step
test('a canonical manifest declaring no harnesses stays exit 0 and points at doctor', () => {
	writeWorkspaceManifest({ name: 'pods', version: '1.0.0', description: 'a workspace plugin' })
	const r = build()
	expect(r.status).toBe(0)
	expect(r.stderr).toMatch(/nothing to build/)
	expect(r.stderr).toMatch(/\/universal-plugin:doctor/)
	expect(built()).toBe(false)
})

// Scenario: a pre-0.6 vendorExtensions block that derives nothing fails loud
test('a top-level vendorExtensions block that derives nothing exits 1 naming the signal', () => {
	writeWorkspaceManifest({ name: 'pods', version: '1.0.0', vendorExtensions: { 'claude-code': {} } })
	const r = build()
	expect(r.status).toBe(1)
	expect(r.stderr).toMatch(/vendorExtensions/)
	expect(r.stderr).toMatch(/\/universal-plugin:doctor/)
	expect(built()).toBe(false)
})

// Scenario: a shadowing .plugin/plugin.json that derives nothing fails loud
test('a shadowing .plugin/plugin.json that derives nothing exits 1 naming the signal', () => {
	writeWorkspaceManifest({ name: 'pods', version: '1.0.0', description: 'a workspace plugin' })
	fs.mkdirSync(path.join(workspacePackage, '.plugin'), { recursive: true })
	fs.writeFileSync(path.join(workspacePackage, '.plugin/plugin.json'), '{"name":"pods"}\n')
	const r = build()
	expect(r.status).toBe(1)
	expect(r.stderr).toMatch(/\.plugin\/plugin\.json/)
	expect(r.stderr).toMatch(/\/universal-plugin:doctor/)
	expect(built()).toBe(false)
})

// Scenario: a pre-0.6 signal beside harnesses that still derive is not a build failure
test('a shadowing .plugin/plugin.json beside deriving harnesses is not a build failure', () => {
	fs.mkdirSync(path.join(workspacePackage, '.plugin'), { recursive: true })
	fs.writeFileSync(path.join(workspacePackage, '.plugin/plugin.json'), '{"name":"pods"}\n')
	const r = build()
	expect(r.status).toBe(0)
	expect(built()).toBe(true)
})

// Scenario: the build leaves a skill's references/governances/ folder as it is
test('the build leaves a committed governance copy as it is', () => {
	fs.mkdirSync(path.join(workspacePackage, 'references'), { recursive: true })
	fs.writeFileSync(path.join(workspacePackage, 'references', 'plugin-design.md'), '# Plugin Design\n\nnew\n')
	const copy = path.join(workspacePackage, 'skills', 'init', 'references', 'governances', 'plugin-design.md')
	fs.mkdirSync(path.dirname(copy), { recursive: true })
	fs.writeFileSync(
		path.join(workspacePackage, 'skills', 'init', 'SKILL.md'),
		'---\nname: init\n---\n\n# init\n\n## References\n\n- `references/governances/plugin-design.md`\n',
	)
	fs.writeFileSync(copy, '# Plugin Design\n\nold\n')

	const r = build('--format', 'json')

	expect(r.status).toBe(0)
	expect(fs.readFileSync(copy, 'utf8')).toBe('# Plugin Design\n\nold\n')
	expect(JSON.parse(r.stdout)).not.toHaveProperty('governances')
	expect(r.stdout).not.toMatch(/governance/)
})

// Issue #147: a bare dependency the catalog does not list ships a plugin nobody can install. The
// build warns by default and fails under --strict-dependencies.
function writeDependentPlugin() {
	spawnSync('git', ['-C', repo, 'init', '-q'])
	fs.mkdirSync(path.join(repo, '.claude-plugin'), { recursive: true })
	fs.writeFileSync(
		path.join(repo, '.claude-plugin', 'marketplace.json'),
		`${JSON.stringify(
			{
				name: 'uip-pods-local',
				owner: { name: 'pan' },
				plugins: [{ name: 'pods', source: './packages/pods', version: '1.0.0', description: 'a workspace plugin' }],
			},
			null,
			2,
		)}\n`,
	)
	fs.writeFileSync(
		path.join(workspacePackage, 'plugin.json'),
		`${JSON.stringify({
			name: 'pods',
			version: '1.0.0',
			description: 'a workspace plugin',
			extensions: {
				'org.cyberuni.universal-plugin': { harnesses: { 'claude-code': {} }, dependencies: ['cyber-asana'] },
			},
		})}\n`,
	)
}

test('warns about a dependency the refreshed catalog cannot resolve, and stays green', () => {
	writeDependentPlugin()
	const r = build('--json')
	expect(r.status).toBe(0)
	expect(r.stderr).toContain('warn: dependency "cyber-asana" is not listed in ".claude-plugin/marketplace.json"')
	expect(JSON.parse(r.stdout).dependencyIssues).toHaveLength(1)
})

test('--strict-dependencies fails the build on a dependency the catalog cannot resolve', () => {
	writeDependentPlugin()
	const r = build('--strict-dependencies')
	expect(r.status).toBe(1)
	expect(r.stderr).toContain('dependency "cyber-asana" is not listed')
})

test('compiles declared script entries and reports a row for each', () => {
	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	manifest.extensions['org.cyberuni.universal-plugin'].scripts = {
		'skills/a/scripts/a.mjs': { source: 'src/a.ts', command: 'a' },
	}
	fs.writeFileSync(manifestPath, JSON.stringify(manifest))
	fs.mkdirSync(path.join(workspacePackage, 'src'))
	fs.writeFileSync(path.join(workspacePackage, 'src/a.ts'), "const n: number = 1\nconsole.log('ran', n)\n")

	const r = build('--format', 'json')

	expect(r.status).toBe(0)
	expect(JSON.parse(r.stdout).scripts).toEqual([
		{ path: 'skills/a/scripts/a.mjs', source: 'src/a.ts', status: 'compiled', bytes: expect.any(Number) },
	])
	const run = spawnSync('node', [path.join(workspacePackage, 'skills/a/scripts/a.mjs')], { encoding: 'utf8' })
	expect(run.stdout).toBe('ran 1\n')
	expect(JSON.parse(build('--dry-run', '--format', 'json').stdout).scripts[0].status).toBe('unchanged')
})

// Scenarios: --check passes / fails naming each compiled script that is behind; --dry-run exits 0 (issue #191)
test('--check exits 1 naming a missing or stale script, writes nothing, and --dry-run stays 0', () => {
	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	manifest.extensions['org.cyberuni.universal-plugin'].scripts = { 'a.mjs': 'src/a.ts', 'b.mjs': 'src/b.ts' }
	fs.writeFileSync(manifestPath, JSON.stringify(manifest))
	fs.mkdirSync(path.join(workspacePackage, 'src'))
	fs.writeFileSync(path.join(workspacePackage, 'src/a.ts'), "console.log('a')\n")
	fs.writeFileSync(path.join(workspacePackage, 'src/b.ts'), "console.log('b')\n")
	expect(build().status).toBe(0)
	expect(build('--check').status).toBe(0)

	fs.writeFileSync(path.join(workspacePackage, 'src/a.ts'), "console.log('a2')\n")
	fs.rmSync(path.join(workspacePackage, 'b.mjs'))
	const before = fs.readFileSync(path.join(workspacePackage, 'a.mjs'), 'utf8')

	const r = build('--check')

	expect(r.status).toBe(1)
	expect(r.stderr).toContain('error: 2 compiled scripts are behind: a.mjs (stale), b.mjs (missing)')
	expect(fs.readFileSync(path.join(workspacePackage, 'a.mjs'), 'utf8')).toBe(before)
	expect(fs.existsSync(path.join(workspacePackage, 'b.mjs'))).toBe(false)
	expect(build('--dry-run').status).toBe(0)
})

// Scenarios: a plugin whose compiled scripts nothing checks is warned about / is not once a script
// checks it (issue #334)
test('warns on a workspace package whose compiled scripts nothing checks, and not once one does', () => {
	expect(spawnSync('git', ['init', '-q', repo]).status).toBe(0)
	fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ private: true }))
	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	manifest.extensions['org.cyberuni.universal-plugin'].scripts = { 'a.mjs': 'src/a.ts' }
	fs.writeFileSync(manifestPath, JSON.stringify(manifest))
	fs.mkdirSync(path.join(workspacePackage, 'src'))
	fs.writeFileSync(path.join(workspacePackage, 'src/a.ts'), "console.log('a')\n")

	const unchecked = build()
	expect(unchecked.status).toBe(0)
	expect(unchecked.stderr).toContain(
		'warn: pods (packages/pods) declares 1 compiled skill script, but no package.json script or CI workflow runs "plugin build --check" for it',
	)
	expect(unchecked.stderr).toContain(
		'add to the "scripts" of ../../package.json: "check": "universal-plugin plugin build --check --root packages/pods"',
	)
	expect(JSON.parse(build('--check', '--format', 'json').stdout).warnings).toEqual([
		expect.stringContaining('declares 1 compiled skill script'),
	])

	fs.writeFileSync(
		path.join(workspacePackage, 'package.json'),
		JSON.stringify({ name: 'pods', scripts: { check: 'universal-plugin plugin build --check' } }),
	)
	expect(build('--check').stderr).not.toContain('compiled skill script')
})

// Scenarios: --check passes when every derived file is current / fails naming a vendor manifest
// behind plugin.json / fails naming a vendor manifest that is missing
test('--check exits 1 naming a stale or missing vendor manifest, and writes nothing', () => {
	const derived = path.join(workspacePackage, '.claude-plugin/plugin.json')

	const missing = build('--check')
	expect(missing.status).toBe(1)
	expect(missing.stderr).toContain(
		'error: 1 derived file is behind plugin.json: .claude-plugin/plugin.json (missing) — run "universal-plugin plugin build" and commit the result (--check)',
	)
	expect(built()).toBe(false)

	expect(build().status).toBe(0)
	expect(build('--check').status).toBe(0)

	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	manifest.description = 'a changed description'
	fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, '\t')}\n`)
	const before = fs.readFileSync(derived, 'utf8')

	const stale = build('--check')
	expect(stale.status).toBe(1)
	expect(stale.stderr).toContain('.claude-plugin/plugin.json (stale)')
	expect(fs.readFileSync(derived, 'utf8')).toBe(before)
	expect(build('--dry-run').status).toBe(0)
})

// Scenario: --check fails naming a catalog the refresh would rewrite
test('--check exits 1 naming a catalog the refresh would rewrite, and leaves it as it is', () => {
	spawnSync('git', ['-C', repo, 'init', '-q'])
	const catalogPath = path.join(repo, '.claude-plugin', 'marketplace.json')
	fs.mkdirSync(path.dirname(catalogPath), { recursive: true })
	const catalog = (version: string) =>
		`${JSON.stringify({ name: 'pan-repo-local', owner: { name: 'pan' }, plugins: [{ name: 'pods', source: './packages/pods', version }] }, null, 2)}\n`
	fs.writeFileSync(catalogPath, catalog('0.1.0'))
	expect(build().status).toBe(0)
	expect(build('--check').status).toBe(0)

	fs.writeFileSync(catalogPath, catalog('0.1.0'))
	const r = build('--check')

	expect(r.status).toBe(1)
	expect(r.stderr).toContain('error: 1 derived file is behind plugin.json: .claude-plugin/marketplace.json (stale)')
	expect(fs.readFileSync(catalogPath, 'utf8')).toBe(catalog('0.1.0'))
})

// Scenarios: a forward entry writes a forwarding script; --check reports a missing forwarder (ADR-0022)
test('--check covers a CLI forwarder, and plugin version restamps it', () => {
	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	manifest.extensions['org.cyberuni.universal-plugin'].scripts = {
		'skills/a/scripts/pods.mjs': { forward: 'pods' },
	}
	fs.writeFileSync(manifestPath, JSON.stringify(manifest))
	fs.mkdirSync(path.join(workspacePackage, '.agents'))
	fs.writeFileSync(path.join(workspacePackage, '.agents/universal-plugin.json'), JSON.stringify({ packagePath: '.' }))
	fs.writeFileSync(
		path.join(workspacePackage, 'package.json'),
		JSON.stringify({ name: 'pods', version: '0.0.0-development', bin: { pods: 'bin/pods.mjs' } }),
	)
	const forwarder = path.join(workspacePackage, 'skills/a/scripts/pods.mjs')

	expect(build('--check').status).toBe(1)
	expect(build().status).toBe(0)
	expect(fs.readFileSync(forwarder, 'utf8')).toContain('"version":"1.0.0"')
	expect(build('--check').status).toBe(0)

	const stamp = spawnSync('node', [bin, 'plugin', 'version', '1.1.0', '--no-build'], {
		cwd: workspacePackage,
		encoding: 'utf8',
		env: { ...process.env, NODE_NO_WARNINGS: '1' },
	})
	expect(stamp.status).toBe(0)
	expect(fs.readFileSync(forwarder, 'utf8')).toContain('"version":"1.1.0"')
	// The forwarder is current; only the manifest `--no-build` left unbuilt is behind.
	const check = build('--check')
	expect(check.status).toBe(1)
	expect(check.stderr).toContain('.claude-plugin/plugin.json (stale)')
	expect(check.stderr).not.toContain('compiled script')
})

test('exits 1 when a script entry fails to compile', () => {
	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	manifest.extensions['org.cyberuni.universal-plugin'].scripts = { 'a.mjs': 'src/missing.ts' }
	fs.writeFileSync(manifestPath, JSON.stringify(manifest))

	const r = build()

	expect(r.status).toBe(1)
	expect(r.stderr).toContain('script source "src/missing.ts" for a.mjs not found')
	expect(r.stdout).toContain('summary: "built 1, skipped 0, failed 1, scripts 1"')
	expect(built()).toBe(true)
})

// Scenario: a forward entry for a plugin that ships to no package fails the build (issue #295)
test('exits 1 and counts a refused forward entry as failed in the summary', () => {
	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	// `packagePath` in plugin.json is never read, so the plugin ships to no package.
	manifest.extensions['org.cyberuni.universal-plugin'].packagePath = '.'
	manifest.extensions['org.cyberuni.universal-plugin'].scripts = {
		'skills/a/scripts/pods.mjs': { forward: 'pods' },
		'skills/b/scripts/pods.mjs': { forward: 'pods' },
	}
	fs.writeFileSync(manifestPath, JSON.stringify(manifest))
	fs.writeFileSync(
		path.join(workspacePackage, 'package.json'),
		JSON.stringify({ name: 'pods', version: '0.0.0-development', bin: { pods: 'bin/pods.mjs' } }),
	)

	const r = build()
	expect(r.status).toBe(1)
	expect(r.stderr).toContain('ships to no package')
	expect(r.stdout).toContain('summary: "built 1, skipped 0, failed 2, scripts 2"')

	const json = build('--format', 'json')
	expect(json.status).toBe(1)
	expect(JSON.parse(json.stdout).summary.failed).toBe(2)

	expect(build('--check').status).toBe(1)
})

// Scenario: a forwarder named differently from its bin fails the check (issue #304)
test('--check exits 1 and counts a forwarder named differently from its bin as failed', () => {
	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	manifest.extensions['org.cyberuni.universal-plugin'].scripts = { 'skills/a/scripts/run.mjs': { forward: 'pods' } }
	fs.writeFileSync(manifestPath, JSON.stringify(manifest))
	expect(build().status).toBe(1)

	const r = build('--check')
	expect(r.status).toBe(1)
	expect(r.stderr).toContain('forwards to pods, so it must be named pods.mjs')
	expect(r.stdout).toContain('failed 1')

	const json = build('--check', '--format', 'json')
	expect(json.status).toBe(1)
	expect(JSON.parse(json.stdout).summary.failed).toBe(1)
})

// Scenario: a leftover launchers key warns and writes nothing (ADR-0021)
test('a leftover launchers key warns, writes no bin/, and never reaches a derived manifest', () => {
	const manifestPath = path.join(workspacePackage, 'plugin.json')
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
	manifest.extensions['org.cyberuni.universal-plugin'].launchers = { pods: 'dist/cli.js' }
	fs.writeFileSync(manifestPath, JSON.stringify(manifest))
	const r = build()
	expect(r.status).toBe(0)
	expect(r.stderr).toMatch(/launchers is no longer supported/)
	expect(fs.existsSync(path.join(workspacePackage, 'bin/pods'))).toBe(false)
	const derived = fs.readFileSync(path.join(workspacePackage, '.claude-plugin/plugin.json'), 'utf8')
	expect(derived).not.toContain('launchers')
})
