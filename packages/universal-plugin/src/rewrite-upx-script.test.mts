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

// Keeps the machine's own ignore list, and any repository above the temp folder, out of the cases.
function gitEnv() {
	return {
		...process.env,
		GIT_CEILING_DIRECTORIES: path.dirname(root),
		// Never written: git on Windows cannot open the null device as a config file.
		GIT_CONFIG_GLOBAL: path.join(root, 'no-gitconfig'),
		GIT_CONFIG_NOSYSTEM: '1',
		XDG_CONFIG_HOME: root,
	}
}

function git(cwd: string, ...args: string[]) {
	expect(spawnSync('git', args, { cwd: path.join(root, cwd), env: gitEnv() }).status).toBe(0)
}

function run(...args: string[]) {
	return runIn('.', args)
}

function runIn(cwd: string, args: string[], env: NodeJS.ProcessEnv = gitEnv()) {
	const result = spawnSync(process.execPath, [script, ...args], { cwd: path.join(root, cwd), env, encoding: 'utf8' })
	expect(result.status).toBe(0)
	// The script prints paths with the platform's separator.
	return result.stdout.replaceAll('\\', '/')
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

test('without git, --all skips folders by name and rewrites no other file', () => {
	const skipped = ['node_modules', '.git', 'dist', 'build', '.turbo'].map((dir) => `${dir}/x/SKILL.md`)
	for (const file of ['skills/a/SKILL.md', ...skipped]) write(file, pinned)
	expect(run('--all')).toContain('1 file(s) rewritten')
	expect(read('skills/a/SKILL.md')).toBe('upx demo@^1')
	for (const file of skipped) expect(read(file)).toBe(pinned)
})

test('without git, names each skipped folder that holds a SKILL.md', () => {
	write('skills/build/SKILL.md', pinned)
	write('dist/skills/x/SKILL.md', pinned)
	write('.turbo/cache.txt', '')
	const output = run('--all')
	expect(output).toContain(`skip (folder name, no git): ${path.join('skills', 'build')}`)
	expect(output).toContain('skip (folder name, no git): dist')
	expect(output).not.toContain('.turbo')
})

test('with git missing from PATH, falls back to skipping by folder name', () => {
	git('.', 'init', '-q')
	write('skills/a/SKILL.md', pinned)
	write('dist/x/SKILL.md', pinned)
	const env = { ...gitEnv(), PATH: '', Path: '' }
	expect(runIn('.', ['--all'], env)).toContain('skip (folder name, no git): dist')
	expect(read('skills/a/SKILL.md')).toBe('upx demo@^1')
	expect(read('dist/x/SKILL.md')).toBe(pinned)
})

const sources = [
	'skills/build/SKILL.md',
	'skills/dist/SKILL.md',
	'skills/tracked/build/SKILL.md',
	'skills/é x/SKILL.md',
]
const ignored = ['dist/skills/x/SKILL.md', 'out/skills/x/SKILL.md']

function repository() {
	git('.', 'init', '-q')
	write('.gitignore', '/dist/\nout/\n')
	for (const file of [...sources, ...ignored]) write(file, pinned)
	git('.', 'add', 'skills/tracked')
}

test.each(['--all', '.'])('in a git repository, %s scans every source skill and no ignored one', (target) => {
	repository()
	expect(run(target)).toContain(`${sources.length} scanned`)
	for (const file of sources) expect(read(file)).toBe('upx demo@^1')
	for (const file of ignored) expect(read(file)).toBe(pinned)
})

test('in a git repository, a parent folder argument finds skills named build and dist', () => {
	repository()
	expect(run('skills')).toContain(`${sources.length} scanned`)
})

test('in a git repository, searches from a subfolder', () => {
	repository()
	expect(runIn('skills', ['--all'])).toContain(`${sources.length} scanned`)
})

test('scans no file that is deleted but still in the index', () => {
	repository()
	write('skills/gone/SKILL.md', pinned)
	git('.', 'add', 'skills/gone')
	fs.rmSync(path.join(root, 'skills/gone'), { recursive: true })
	expect(run('--all')).toContain(`${sources.length} scanned`)
})

test('scans no SKILL.md below a skill folder', () => {
	git('.', 'init', '-q')
	write('skills/a/SKILL.md', pinned)
	write('skills/a/evals/files/x/SKILL.md', pinned)
	expect(run('--all')).toContain('1 scanned')
	expect(read('skills/a/evals/files/x/SKILL.md')).toBe(pinned)
})

test('scans a nested repository by its own ignore list, and no node_modules', () => {
	git('.', 'init', '-q')
	write('lib/skills/build/SKILL.md', pinned)
	write('lib/.gitignore', 'out/\n')
	write('lib/out/SKILL.md', pinned)
	write('node_modules/x/SKILL.md', pinned)
	git('lib', 'init', '-q')
	expect(run('--all')).toContain('1 scanned')
	expect(read('lib/skills/build/SKILL.md')).toBe('upx demo@^1')
})

test('says that an ignored folder argument is not scanned', () => {
	repository()
	expect(run('out')).toContain('skip (ignored by git): out')
	expect(read('out/skills/x/SKILL.md')).toBe(pinned)
})

test.each([['out/skills/x'], ['out/skills/x/SKILL.md'], ['out/skills/*']])(
	'reads an ignored skill named by "%s", and a second run changes nothing',
	(target) => {
		repository()
		run(target)
		expect(read('out/skills/x/SKILL.md')).toBe('upx demo@^1')
		expect(run(target)).toContain('0 file(s) rewritten')
	},
)

test('--dry-run reports the rewrite and writes nothing', () => {
	write('SKILL.md', pinned)
	expect(run('SKILL.md', '--dry-run')).toContain('[dry-run] rewrite (1): SKILL.md')
	expect(read('SKILL.md')).toBe(pinned)
})

const others = ['skills/a/README.md', 'skills/a/references/x.md', 'skills/a/references/deep/build/y.md']

test.each([['--all'], ['skills/a'], ['skills/a/SKILL.md'], ['skills/*']])(
	'rewrites the other Markdown files of a skill given as "%s" and reports each',
	(target) => {
		write('skills/a/SKILL.md', '# a')
		for (const file of others) write(file, pinned)
		const output = run(target)
		for (const file of others) {
			expect(read(file)).toBe('upx demo@^1')
			expect(output).toContain(`rewrite (1): ${file}`)
		}
	},
)

test('leaves every Markdown file of a pin-exempt skill', () => {
	write('skills/a/SKILL.md', '---\nmetadata:\n  pin-exempt: true\n---\n')
	for (const file of others) write(file, pinned)
	expect(run('--all')).toContain('1 skill(s) skipped (pin-exempt)')
	for (const file of others) expect(read(file)).toBe(pinned)
})

test('leaves Markdown that belongs to no skill, eval fixtures, and scripts', () => {
	const files = ['README.md', 'skills/README.md', 'skills/a/evals/files/x/notes.md', 'skills/a/scripts/run.sh']
	write('skills/a/SKILL.md', '# a')
	for (const file of files) write(file, pinned)
	run('--all')
	for (const file of files) expect(read(file)).toBe(pinned)
})

test('leaves a nested pin-exempt skill inside another skill', () => {
	write('skills/a/SKILL.md', '# a')
	write('skills/a/nested/SKILL.md', '---\npin-exempt: true\n---\n')
	write('skills/a/nested/notes.md', pinned)
	run('--all')
	expect(read('skills/a/nested/notes.md')).toBe(pinned)
})

test.each([
	['on its own line', `${pinned} <!-- upx: keep -->`],
	['above its line', `<!-- upx: keep -->\n\n${pinned}`],
	['above its fenced block', `<!-- upx: keep -->\n\`\`\`json\n{\n  "run": "${pinned}"\n}\n\`\`\``],
	['above a CRLF fenced block', `<!-- upx: keep -->\r\n~~~\r\n${pinned}\r\n~~~`],
])('keeps a call marked %s and reports it', (_, marked) => {
	write('skills/a/SKILL.md', '# a')
	write('skills/a/references/x.md', marked)
	const output = run('--all')
	expect(read('skills/a/references/x.md')).toBe(marked)
	expect(output).toContain('kept (marked upx: keep): skills/a/references/x.md:')
	expect(output).toContain('1 call(s) kept')
})

test('rewrites the calls after the marked line or block', () => {
	write(
		'SKILL.md',
		`<!-- upx: keep -->\n\`\`\`\n${pinned}\n\`\`\`\n${pinned}\n<!-- upx: keep -->\n${pinned}\n${pinned}`,
	)
	run('SKILL.md')
	expect(read('SKILL.md')).toBe(
		`<!-- upx: keep -->\n\`\`\`\n${pinned}\n\`\`\`\nupx demo@^1\n<!-- upx: keep -->\n${pinned}\nupx demo@^1`,
	)
})

test('a second run changes nothing', () => {
	write('skills/a/SKILL.md', pinned)
	write('skills/a/references/x.md', `${pinned}\n${pinned} <!-- upx: keep -->`)
	run('--all')
	const first = [read('skills/a/SKILL.md'), read('skills/a/references/x.md')]
	expect(run('--all')).toContain('0 file(s) rewritten')
	expect([read('skills/a/SKILL.md'), read('skills/a/references/x.md')]).toEqual(first)
})

test('in a git repository, leaves the Markdown a skill ignores, in nested repositories too', () => {
	git('.', 'init', '-q')
	write('.gitignore', 'out/\n')
	write('skills/a/SKILL.md', '# a')
	write('skills/a/lib/.gitignore', 'gen/\n')
	git('skills/a/lib', 'init', '-q')
	const read_ = ['skills/a/references/x.md', 'skills/a/lib/y.md']
	const left = ['skills/a/out/z.md', 'skills/a/lib/gen/z.md']
	for (const file of [...read_, ...left]) write(file, pinned)
	run('--all')
	for (const file of read_) expect(read(file)).toBe('upx demo@^1')
	for (const file of left) expect(read(file)).toBe(pinned)
})

test('reads the other Markdown files of an ignored skill named directly', () => {
	repository()
	write('out/skills/x/references/y.md', pinned)
	run('out/skills/x')
	expect(read('out/skills/x/references/y.md')).toBe('upx demo@^1')
})

// Creating a symbolic link needs a privilege on Windows.
test.skipIf(process.platform === 'win32')('leaves a symbolic link to a file outside the skill', () => {
	write('README.md', pinned)
	write('skills/a/SKILL.md', '# a')
	fs.symlinkSync(path.join(root, 'README.md'), path.join(root, 'skills/a/notes.md'))
	run('--all')
	expect(read('README.md')).toBe(pinned)
})
