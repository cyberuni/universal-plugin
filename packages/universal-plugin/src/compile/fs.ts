import * as fs from 'node:fs'
import * as path from 'node:path'

import type { CommandSource } from './check-coverage.js'

/** The files that may run `plugin build --check` for the plugin at `root`: the scripts of every
 *  `package.json` from `extra` and from the plugin root up to `repoRoot`, and every workflow under
 *  `repoRoot/.github/workflows`. Paths are `/`-separated and relative to `repoRoot`. A file that
 *  cannot be read or parsed is left out. */
export function gatherCommandSources(root: string, repoRoot: string, extra: string[] = []): CommandSource[] {
	const dirs = new Set(extra.map((dir) => path.resolve(dir)))
	for (let dir = path.resolve(root); ; dir = path.dirname(dir)) {
		dirs.add(dir)
		if (dir === path.resolve(repoRoot) || path.dirname(dir) === dir) break
	}

	const sources: CommandSource[] = []
	for (const dir of dirs) {
		const scripts = readScripts(path.join(dir, 'package.json'))
		if (scripts === null) continue
		const base = relativePath(repoRoot, dir)
		sources.push({ file: base === '' ? 'package.json' : `${base}/package.json`, base, text: scripts, ci: false })
	}

	const workflows = path.join(repoRoot, '.github', 'workflows')
	if (fs.existsSync(workflows)) {
		for (const file of fs.readdirSync(workflows).filter((name) => /\.ya?ml$/.test(name))) {
			const text = readText(path.join(workflows, file))
			if (text !== null) sources.push({ file: `.github/workflows/${file}`, base: '', text, ci: true })
		}
	}
	return sources
}

/** The script values of a `package.json`, one per line; `null` when it is absent or unreadable. */
function readScripts(file: string): string | null {
	const text = readText(file)
	if (text === null) return null
	try {
		const scripts = (JSON.parse(text) as { scripts?: unknown }).scripts
		if (typeof scripts !== 'object' || scripts === null) return ''
		return Object.values(scripts)
			.filter((value): value is string => typeof value === 'string')
			.join('\n')
	} catch {
		return null
	}
}

function readText(file: string): string | null {
	try {
		return fs.readFileSync(file, 'utf8')
	} catch {
		return null
	}
}

/** `to` relative to `from`, `/`-separated; empty when they are the same. */
export function relativePath(from: string, to: string): string {
	return path.relative(from, to).split(path.sep).join('/')
}
