#!/usr/bin/env node
// Rewrites `npx <pkg>@<version>` references inside SKILL.md files to the fast local-first
// `upx <pkg>@^<major>` form. See ../SKILL.md for the full contract; this is the mechanism.
//
// Usage:
//   node rewrite-upx.mjs --all                    # every SKILL.md under cwd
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
// Idempotent: a second run finds no more `npx <pkg>@<semver>` occurrences to rewrite.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { locatePins } from '../pin/pin.js'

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

function findSkillFiles(root: string): string[] {
	const out: string[] = []
	const st = statSync(root, { throwIfNoEntry: false })
	if (!st) return out
	if (st.isFile()) {
		if (root.endsWith('SKILL.md')) out.push(root)
		return out
	}
	if (st.isDirectory()) {
		const direct = join(root, 'SKILL.md')
		if (statSync(direct, { throwIfNoEntry: false })?.isFile()) {
			out.push(direct)
			return out // a skill dir given directly — don't also recurse into it
		}
		for (const entry of readdirSync(root, { withFileTypes: true })) {
			if (entry.isDirectory()) {
				if (SKIP_DIRS.has(entry.name)) continue
				out.push(...findSkillFiles(join(root, entry.name)))
			}
		}
	}
	return out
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
