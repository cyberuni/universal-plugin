#!/usr/bin/env node
// Rewrites `npx <pkg>@<version>` references inside SKILL.md files to the fast local-first
// `upx <pkg>@^<major>` form. See ../SKILL.md for the full contract; this is the mechanism.
//
// Usage:
//   node rewrite-upx.mjs --all                    # every source SKILL.md under cwd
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
//   - any SKILL.md whose frontmatter declares `pin-exempt: true` — its versions are illustration
//     (the same convention `plugin version` uses)
//
// Which files a folder (or `--all`) holds: in a git repository, the tracked ones and the new ones that
// are not ignored, whatever the folders are called. Without git, build output is skipped by folder name,
// and each skipped folder that holds a SKILL.md is named. A skill folder or SKILL.md named directly is
// always read.
//
// Idempotent: a second run finds no more `npx <pkg>@<semver>` occurrences to rewrite.

import { spawnSync } from 'node:child_process'
import { type Dirent, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

import { locatePins } from '../pin/pin.js'

/** Folders skipped by name where there is no git ignore list to read. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.turbo'])

const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---/
const PIN_EXEMPT_PATTERN = /(^|\n)\s*pin-exempt:\s*true\s*(\n|$)/

/** The runner options `upx` takes the same way `npx` does. A call with any other stays on `npx`. */
const UPX_OPTIONS = new Set(['-y', '--yes'])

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

// Calls are read with the reader `plugin version` uses, so the two agree on which word is the package.
function rewriteContent(content: string) {
	let next = content
	let changed = 0
	const left: { line: number; options: string[] }[] = []
	// Last call first, so the offsets of the earlier ones stay true.
	for (const pin of locatePins(content).reverse()) {
		const { runner, runnerAt, options, versionStart, versionEnd } = pin
		if (runner !== 'npx' || /\w/.test(content[runnerAt - 1] ?? '')) continue
		const version = content.slice(versionStart, versionEnd)
		if (!SEMVER_PATTERN.test(version)) continue // placeholder or dist-tag — leave alone
		const unsupported = options.filter((option) => !UPX_OPTIONS.has(option))
		if (unsupported.length > 0) {
			// An option's value is not an option, so only the names are reported.
			const names = unsupported.filter((o) => o.startsWith('-')).map((o) => o.split('=')[0]!)
			left.unshift({ line: content.slice(0, runnerAt).split('\n').length, options: names })
			continue
		}
		changed++
		next = `${next.slice(0, runnerAt)}upx${next.slice(runnerAt + runner.length, versionStart)}${caretRange(version)}${next.slice(versionEnd)}`
	}
	return { next, changed, left }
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

	const { files, dryRun } = resolveTargets(args)
	if (files.length === 0) {
		console.error('no SKILL.md files matched — nothing to do')
		process.exit(0)
	}

	let touched = 0
	let skippedExempt = 0
	let leftCalls = 0
	for (const file of files) {
		const abs = resolve(file)
		const content = readFileSync(abs, 'utf8')
		if (isPinExempt(content)) {
			skippedExempt++
			console.log(`skip (pin-exempt): ${file}`)
			continue
		}
		const { next, changed, left } = rewriteContent(content)
		for (const { line, options } of left) {
			console.log(`left (upx has no ${options.join(', ')}): ${file}:${line}`)
		}
		leftCalls += left.length
		if (changed === 0) continue
		touched++
		console.log(`${dryRun ? '[dry-run] ' : ''}rewrite (${changed}): ${file}`)
		if (!dryRun) writeFileSync(abs, next, 'utf8')
	}

	const leftNote = leftCalls > 0 ? `, ${leftCalls} call(s) left` : ''
	console.log(
		`\n${touched} file(s) rewritten, ${skippedExempt} skipped (pin-exempt), ${files.length} scanned${leftNote}.`,
	)
}

main()
