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
