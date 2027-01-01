#!/usr/bin/env node
// Rewrites `npx <pkg>@<version>` references in a skill's Markdown files to the fast local-first
// `upx <pkg>@^<major>` form. See ../SKILL.md for the full contract; this is the mechanism.
//
// Usage:
//   node rewrite-upx.mjs --all                    # every source skill under cwd
//   node rewrite-upx.mjs skills/my-skill           # one skill (dir or SKILL.md path)
//   node rewrite-upx.mjs skills/a skills/b/SKILL.md skills/c-*   # a named set (paths + globs)
//   node rewrite-upx.mjs --all --dry-run           # report only, write nothing
//
// Rewrite rule: `npx <pkg>@<concrete-semver>` -> `upx <pkg>@^<major>` (caret on the major, so
// one global `upx` install serves many pinned callers). A `0.x` pin instead becomes
// `upx <pkg>@^0.<minor>` — under semver a `0.x` minor bump is breaking, so `^0` would be far too
// loose. Left alone:
//   - `@<placeholder>` (non-semver, e.g. `@<version>`) — not a real pin
//   - dist-tags (e.g. `@next`, `@latest`) — upx can't range-match these, they go to npx anyway
//   - a call with a runner option `upx` does not have, such as `--prefix`; the output names the file,
//     line and option (`-y` and `--yes` are kept)
//   - any occurrence already using `upx` — nothing to rewrite
//   - every file of a skill whose SKILL.md frontmatter declares `pin-exempt: true` — its versions are
//     illustration (the same convention `plugin version` uses)
//   - a call marked `<!-- upx: keep -->`: on the call's own line, or on a line by itself above the
//     call's line or above the fenced block that holds it
//
// A skill is a folder with a SKILL.md. Its Markdown files are all the `.md` files in it, nested
// folders included, except its `evals/` folder, whose fixtures hold `npx` calls on purpose, and a
// nested folder that is a skill of its own. Markdown that belongs to no skill is not read.
//
// Which files a folder (or `--all`) holds: in a git repository, the tracked ones and the new ones that
// are not ignored, whatever the folders are called. Without git, build output is skipped by folder name,
// and each skipped folder that holds a SKILL.md is named. A skill folder or SKILL.md named directly is
// always read. A skill's other Markdown files follow the same rule: what git ignores is left, unless
// the skill's own SKILL.md is ignored and the skill was named, and then all of them are read.
//
// Idempotent: a second run finds no more `npx <pkg>@<semver>` occurrences to rewrite.

import { spawnSync } from 'node:child_process'
import { type Dirent, existsSync, lstatSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'

import { locatePins } from '../pin/pin.js'

/** Folders skipped by name where there is no git ignore list to read. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.turbo'])

const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---/
const PIN_EXEMPT_PATTERN = /(^|\n)\s*pin-exempt:\s*true\s*(\n|$)/

/** The runner options `upx` takes the same way `npx` does. A call with any other stays on `npx`. */
const UPX_OPTIONS = new Set(['-y', '--yes'])

const KEEP_MARKER = '<!-- upx: keep -->'
const FENCE_PATTERN = /^\s*(`{3,}|~{3,})/

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

function isPinExempt(content: string) {
	const match = FRONTMATTER_PATTERN.exec(content)
	if (!match) return false
	return PIN_EXEMPT_PATTERN.test(match[1])
}

// `>=1.0.0` → `^<major>` (any release in that major). A `0.x` version is special: under semver a
// `0.x` minor bump is a breaking change, so `^0` (= `>=0.0.0 <1.0.0`) is far too loose — pin the
// minor instead with `^0.<minor>` (= that `0.<minor>.x` line only).
function caretRange(version: string) {
	const [major, minor] = version.split('.')
	return major === '0' ? `^0.${minor}` : `^${major}`
}

/** The 1-based numbers of the lines whose calls an author marked to stay on `npx`. */
function keptLines(content: string) {
	const lines = content.split(/\r?\n/)
	const kept = new Set<number>()
	for (let i = 0; i < lines.length; i++) {
		if (!lines[i]!.includes(KEEP_MARKER)) continue
		kept.add(i + 1)
		if (lines[i]!.trim() !== KEEP_MARKER) continue
		let from = i + 1
		while (from < lines.length && lines[from]!.trim() === '') from++
		let to = from
		const fence = FENCE_PATTERN.exec(lines[from] ?? '')?.[1]
		if (fence) {
			// A fence closes on a bare run of its own character, at least as long as the opening one.
			const close = new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`)
			do to++
			while (to < lines.length && !close.test(lines[to]!))
		}
		for (let line = from; line <= to; line++) kept.add(line + 1)
	}
	return kept
}

// Calls are read with the reader `plugin version` uses, so the two agree on which word is the package.
function rewriteContent(content: string) {
	let next = content
	let changed = 0
	const left: { line: number; options: string[] }[] = []
	const kept: number[] = []
	const marked = keptLines(content)
	// Last call first, so the offsets of the earlier ones stay true.
	for (const pin of locatePins(content).reverse()) {
		const { runner, runnerAt, options, versionStart, versionEnd } = pin
		if (runner !== 'npx' || /\w/.test(content[runnerAt - 1] ?? '')) continue
		const version = content.slice(versionStart, versionEnd)
		if (!SEMVER_PATTERN.test(version)) continue // placeholder or dist-tag — leave alone
		const line = content.slice(0, runnerAt).split('\n').length
		if (marked.has(line)) {
			kept.unshift(line)
			continue
		}
		const unsupported = options.filter((option) => !UPX_OPTIONS.has(option))
		if (unsupported.length > 0) {
			// An option's value is not an option, so only the names are reported.
			const names = unsupported.filter((o) => o.startsWith('-')).map((o) => o.split('=')[0]!)
			left.unshift({ line, options: names })
			continue
		}
		changed++
		next = `${next.slice(0, runnerAt)}upx${next.slice(runnerAt + runner.length, versionStart)}${caretRange(version)}${next.slice(versionEnd)}`
	}
	return { next, changed, left, kept }
}

function git(cwd: string, args: string[]) {
	return spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: Number.POSITIVE_INFINITY })
}

// The tracked and the new, not ignored, paths under `dir`, relative to it. `undefined` when git cannot
// say: `dir` is not in a repository, or git is not installed.
function listGitPaths(dir: string) {
	const { status, stdout } = git(dir, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
	if (status !== 0) return undefined
	return [...new Set(stdout.split('\0').filter(Boolean))].sort()
}

// A submodule or a nested repository is listed as one folder, so it is searched as its own repository.
function findInRepository(root: string, paths: string[]) {
	const found: string[] = []
	const nested: string[] = []
	for (const path of paths) {
		const full = join(root, path)
		if (basename(path) === 'SKILL.md') {
			// A file deleted from disk is still listed until the deletion is staged.
			if (statSync(full, { throwIfNoEntry: false })?.isFile()) found.push(full)
		} else if (existsSync(join(full, '.git')) && resolve(full) !== resolve(root)) {
			nested.push(...findSkillFiles(full))
		}
	}
	// As in the folder walk, nothing below a skill folder is a skill of its own (test fixtures, say).
	const skillDirs = new Set(found.map((file) => dirname(file)))
	const isInsideSkill = (file: string) => {
		for (let dir = dirname(dirname(file)); dir !== dirname(dir); dir = dirname(dir)) {
			if (skillDirs.has(dir)) return true
		}
		return false
	}
	return [...found.filter((file) => !isInsideSkill(file)), ...nested]
}

function readEntries(dir: string): Dirent[] {
	try {
		return readdirSync(dir, { withFileTypes: true })
	} catch {
		return []
	}
}

function holdsSkillFile(dir: string): boolean {
	return readEntries(dir).some((entry) =>
		entry.isDirectory() ? holdsSkillFile(join(dir, entry.name)) : entry.name === 'SKILL.md',
	)
}

function walkSkillFiles(root: string): string[] {
	const direct = join(root, 'SKILL.md')
	if (statSync(direct, { throwIfNoEntry: false })?.isFile()) return [direct]
	const out: string[] = []
	for (const entry of readdirSync(root, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue
		const dir = join(root, entry.name)
		if (!SKIP_DIRS.has(entry.name)) out.push(...walkSkillFiles(dir))
		else if (holdsSkillFile(dir)) console.log(`skip (folder name, no git): ${dir}`)
	}
	return out
}

function findSkillFiles(root: string): string[] {
	const st = statSync(root, { throwIfNoEntry: false })
	if (st?.isFile()) return root.endsWith('SKILL.md') ? [root] : []
	if (!st?.isDirectory()) return []
	const direct = join(root, 'SKILL.md')
	if (statSync(direct, { throwIfNoEntry: false })?.isFile()) {
		return [direct] // a skill dir given directly — don't also recurse into it
	}
	const paths = listGitPaths(root)
	if (!paths) return walkSkillFiles(root)
	// Dependencies are not the project's source, even where nothing ignores them.
	const files = findInRepository(
		root,
		paths.filter((path) => !path.split('/').includes('node_modules')),
	)
	if (files.length === 0 && git(root, ['check-ignore', '-q', '.']).status === 0) {
		console.log(`skip (ignored by git): ${root}`)
	}
	return files
}

/**
 * The Markdown files of the skill in `dir` other than its SKILL.md, nested folders included.
 *
 * What git ignores is left, as it is when a folder is searched for skills. A skill whose SKILL.md is
 * itself ignored was named directly, so all of its files are read, as its SKILL.md is. A symbolic link
 * is left: its target can belong to no skill.
 */
function otherMarkdownFiles(dir: string): string[] {
	const ignored = git(dir, ['check-ignore', '-q', 'SKILL.md']).status === 0
	const files = ignored ? walkFiles(dir).map((path) => join(dir, path)) : listFiles(dir)
	return files.filter((file) => {
		const segments = relative(dir, file).split(sep)
		if (!file.endsWith('.md') || segments.join('/') === 'SKILL.md') return false
		if (segments[0] === 'evals' || segments.includes('node_modules')) return false
		// A nested folder with its own SKILL.md is not part of this skill's files.
		if (segments.slice(0, -1).some((_, i) => existsSync(join(dir, ...segments.slice(0, i + 1), 'SKILL.md')))) {
			return false
		}
		return lstatSync(file, { throwIfNoEntry: false })?.isFile() === true
	})
}

/** The files of `dir` that git does not ignore, or every file where git cannot say. */
function listFiles(dir: string): string[] {
	const paths = listGitPaths(dir) ?? walkFiles(dir)
	return paths.flatMap((path) => {
		const full = join(dir, path)
		// A submodule or a nested repository is listed as one folder.
		return existsSync(join(full, '.git')) ? listFiles(full) : [full]
	})
}

/** Every path under `dir`, relative to it, for where git cannot list them. */
function walkFiles(dir: string, prefix = ''): string[] {
	return readEntries(join(dir, prefix)).flatMap((entry) => {
		const path = join(prefix, entry.name)
		if (!entry.isDirectory()) return [path]
		return entry.name === 'node_modules' || entry.name === '.git' ? [] : walkFiles(dir, path)
	})
}

// Minimal glob: only `*` within a single path segment (no `**`). Enough for named-set patterns
// like `skills/foo-*` or `skills/*/SKILL.md`.
function expandGlob(pattern: string) {
	if (!pattern.includes('*')) return null
	const segments = pattern.split('/')
	let bases = ['.']
	for (const seg of segments) {
		if (!seg.includes('*')) {
			bases = bases.map((b) => join(b, seg))
			continue
		}
		const re = new RegExp('^' + seg.split('*').map(escapeRegExp).join('.*') + '$')
		const next = []
		for (const b of bases) {
			const st = statSync(b, { throwIfNoEntry: false })
			if (!st?.isDirectory()) continue
			for (const entry of readdirSync(b)) {
				if (re.test(entry)) next.push(join(b, entry))
			}
		}
		bases = next
	}
	return bases
}

function escapeRegExp(value: string) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function resolveTargets(args: string[]) {
	const all = args.includes('--all')
	const dryRun = args.includes('--dry-run')
	const positional = args.filter((a: string) => a !== '--all' && a !== '--dry-run')

	if (all) return { files: findSkillFiles('.'), dryRun }

	const files = []
	for (const arg of positional) {
		const globbed = expandGlob(arg)
		if (globbed) {
			for (const g of globbed) files.push(...findSkillFiles(g))
		} else {
			files.push(...findSkillFiles(arg))
		}
	}
	return { files: [...new Set(files)], dryRun }
}

function main() {
	const args = process.argv.slice(2)
	if (args.length === 0) {
		console.error('usage: rewrite-upx.mjs (--all | <path-or-glob>...) [--dry-run]')
		process.exit(1)
	}

	const { files: skills, dryRun } = resolveTargets(args)
	if (skills.length === 0) {
		console.error('no SKILL.md files matched — nothing to do')
		process.exit(0)
	}

	let scanned = 0
	let touched = 0
	let skippedExempt = 0
	let leftCalls = 0
	let keptCalls = 0
	for (const skill of skills) {
		if (isPinExempt(readFileSync(resolve(skill), 'utf8'))) {
			scanned++
			skippedExempt++
			console.log(`skip (pin-exempt): ${skill}`)
			continue
		}
		for (const file of [skill, ...otherMarkdownFiles(dirname(skill))]) {
			scanned++
			const abs = resolve(file)
			const { next, changed, left, kept } = rewriteContent(readFileSync(abs, 'utf8'))
			for (const line of kept) console.log(`kept (marked upx: keep): ${file}:${line}`)
			keptCalls += kept.length
			for (const { line, options } of left) {
				console.log(`left (upx has no ${options.join(', ')}): ${file}:${line}`)
			}
			leftCalls += left.length
			if (changed === 0) continue
			touched++
			console.log(`${dryRun ? '[dry-run] ' : ''}rewrite (${changed}): ${file}`)
			if (!dryRun) writeFileSync(abs, next, 'utf8')
		}
	}

	const leftNote = leftCalls > 0 ? `, ${leftCalls} call(s) left` : ''
	const keptNote = keptCalls > 0 ? `, ${keptCalls} call(s) kept` : ''
	console.log(
		`\n${touched} file(s) rewritten, ${skippedExempt} skill(s) skipped (pin-exempt), ${scanned} scanned${leftNote}${keptNote}.`,
	)
}

main()
