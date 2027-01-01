import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

// Every case spawns the script, which a cold CI runner can stretch past the 5s default.
vi.setConfig({ testTimeout: 30_000 })

const script = path.resolve('skills/adopt-upx/scripts/rewrite-upx.mjs')

let root: string

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), 'universal-plugin-rewrite-upx-'))
})
afterEach(() => {
	fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})

function rewrite(content: string) {
	const file = path.join(root, 'SKILL.md')
	fs.writeFileSync(file, content)
	const result = spawnSync('node', [script, 'SKILL.md'], { cwd: root, encoding: 'utf8' })
	expect(result.status).toBe(0)
	return { content: fs.readFileSync(file, 'utf8'), output: result.stdout }
}

test.each([
	['npx demo@1.2.3 build', 'upx demo@^1 build'],
	['npx --yes demo@1.2.3 build', 'upx --yes demo@^1 build'],
	['npx -y @acme/demo@0.2.3 build', 'upx -y @acme/demo@^0.2 build'],
	['run `npx demo@1.2.3`.', 'run `upx demo@^1`.'],
])('rewrites "%s"', (call, expected) => {
	expect(rewrite(call).content).toBe(expected)
})

test.each(['--yes --prefix=/tmp/x', '--yes --prefix /tmp/x'])(
	'leaves a call with "%s" as it is and names the file, line and option',
	(options) => {
		const call = `# demo\nnpx ${options} demo@1.2.3 build`
		const result = rewrite(call)
		expect(result.content).toBe(call)
		expect(result.output).toContain('left (upx has no --prefix): SKILL.md:2')
		expect(result.output).toContain('1 call(s) left')
	},
)

test('rewrites the other calls of a file that has one it leaves', () => {
	const result = rewrite('npx --prefix /tmp/x demo@1.2.3 a\nnpx demo@1.2.3 b')
	expect(result.content).toBe('npx --prefix /tmp/x demo@1.2.3 a\nupx demo@^1 b')
})

test.each(['npx demo@latest', 'npx --prefix /tmp/x demo@<version>', 'pnpx demo@1.2.3', 'upx demo@1.2.3'])(
	'leaves "%s" without reporting it',
	(call) => {
		const result = rewrite(call)
		expect(result.content).toBe(call)
		expect(result.output).not.toContain('left (')
	},
)

function write(file: string, content: string) {
	fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
	fs.writeFileSync(path.join(root, file), content)
}

function read(file: string) {
	return fs.readFileSync(path.join(root, file), 'utf8')
}

function run(...args: string[]) {
	const result = spawnSync('node', [script, ...args], { cwd: root, encoding: 'utf8' })
	expect(result.status).toBe(0)
	return result.stdout
}

const pinned = 'npx demo@1.2.3'

test('leaves a skill marked pin-exempt and reports it', () => {
	const content = `---\nmetadata:\n  pin-exempt: true\n---\n${pinned}`
	const result = rewrite(content)
	expect(result.content).toBe(content)
	expect(result.output).toContain('skip (pin-exempt): SKILL.md')
})

test('rewrites only the skills named by paths and globs', () => {
	for (const name of ['a', 'team-b', 'team-c', 'other']) write(`skills/${name}/SKILL.md`, pinned)
	run('skills/a/SKILL.md', 'skills/team-*')
	expect(['a', 'team-b', 'team-c', 'other'].map((name) => read(`skills/${name}/SKILL.md`))).toEqual([
		'upx demo@^1',
		'upx demo@^1',
		'upx demo@^1',
		pinned,
	])
})

test('--all rewrites every SKILL.md outside the skipped folders and no other file', () => {
	const skipped = ['node_modules', '.git', 'dist', 'build', '.turbo'].map((dir) => `${dir}/x/SKILL.md`)
	for (const file of ['skills/a/SKILL.md', 'skills/a/README.md', ...skipped]) write(file, pinned)
	expect(run('--all')).toContain('1 file(s) rewritten')
	expect(read('skills/a/SKILL.md')).toBe('upx demo@^1')
	for (const file of ['skills/a/README.md', ...skipped]) expect(read(file)).toBe(pinned)
})

test('--dry-run reports the rewrite and writes nothing', () => {
	write('SKILL.md', pinned)
	expect(run('SKILL.md', '--dry-run')).toContain('[dry-run] rewrite (1): SKILL.md')
	expect(read('SKILL.md')).toBe(pinned)
})
