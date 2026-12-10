/** Whether anything keeps a plugin's compiled skill scripts current (issue #334). A plugin can
 *  declare `scripts` and never run `plugin build --check`, so a change to a source ships with the old
 *  `.mjs` and nothing notices. The check that catches it exists; this decides whether it runs.
 *
 *  Pure: the caller reads the files and hands over their text. Every path is `/`-separated and
 *  relative to the repository root, empty at the root. */

/** A file whose text may run `plugin build`. */
export interface CommandSource {
	/** The file, for a message. */
	file: string
	/** The directory a command in it runs from: a `package.json`'s own directory, or the repository
	 *  root for a workflow. */
	base: string
	/** The text: a `package.json`'s script values joined by lines, or a workflow file. */
	text: string
	/** A workflow runs in CI, where a plain `plugin build` followed by a diff is a check too. A
	 *  package script that only writes is not. */
	ci: boolean
}

/** Whether any source runs `plugin build --check` for the plugin at `pluginPath`, or a workflow runs
 *  `plugin build` for it at all.
 *
 *  Read as text, so the rule leans toward finding a check: a command counts when its `--root` names
 *  the plugin from the source's base or from any directory the source changes into
 *  (`working-directory:`, `cd`, `-C`, `--dir`), and a `--root` the text cannot resolve (a variable)
 *  counts too. A command with no `--root` covers the directory it runs in. */
export function runsScriptCheck(sources: CommandSource[], pluginPath: string): boolean {
	return sources.some((source) => {
		const text = withoutComments(source.text)
		const bases = [source.base, ...changedDirectories(text).map((dir) => joinPath(source.base, dir))]
		return buildCommands(text).some(({ check, root }) => {
			if (!check && !source.ci) return false
			if (root !== undefined && /[$%{]/.test(root)) return true
			return bases.some((base) => joinPath(base, root ?? '.') === pluginPath)
		})
	})
}

/** The warning a plugin gets when nothing checks its compiled scripts: what is missing, and the
 *  `check` script `plugin init` writes (#280), with the `package.json` it goes in. */
export function uncheckedScriptsWarning(opts: {
	/** The package name, or the plugin's name without one. */
	label: string
	pluginPath: string
	count: number
	/** The script's name: `check`, or another when the `package.json` already has one. */
	scriptName: string
	/** The script line `plugin init` writes. */
	command: string
	/** Where it goes, relative to the plugin root. */
	packageJson: string
}): string {
	const where = opts.pluginPath === '' ? '' : ` (${opts.pluginPath})`
	const scripts = opts.count === 1 ? '1 compiled skill script' : `${opts.count} compiled skill scripts`
	return `${opts.label}${where} declares ${scripts}, but no package.json script or CI workflow runs "plugin build --check" for it, so a changed source can ship with a stale script — add to the "scripts" of ${opts.packageJson}: "${opts.scriptName}": "${opts.command}"`
}

interface BuildCommand {
	check: boolean
	root?: string
}

/** Every `plugin build` command in the text, with its flags up to the end of the shell command. */
function buildCommands(text: string): BuildCommand[] {
	const out: BuildCommand[] = []
	for (const match of text.matchAll(/\bplugin\s+build\b([^\n;&|]*)/g)) {
		const args = match[1] ?? ''
		const root = /--root(?:=|\s+)(['"]?)([^\s'"]+)\1/.exec(args)?.[2]
		out.push(root === undefined ? { check: /--check\b/.test(args) } : { check: /--check\b/.test(args), root })
	}
	return out
}

/** The directories a source changes into before running a command. */
function changedDirectories(text: string): string[] {
	const patterns = [
		/working-directory:\s*(['"]?)([^\s'"#]+)\1/g,
		/\bcd\s+(['"]?)([^\s'"&;|]+)\1/g,
		/\s(?:-C|--dir)(?:=|\s+)(['"]?)([^\s'"&;|]+)\1/g,
	]
	return patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[2] ?? ''))
}

/** The text without YAML comment lines, which can name a command they do not run. */
function withoutComments(text: string): string {
	return text
		.split('\n')
		.filter((line) => !line.trimStart().startsWith('#'))
		.join('\n')
}

/** `base` joined with `relative` and normalized, `/`-separated; empty at the root. A path that climbs
 *  above the root keeps its `..`, so it matches no plugin inside the repository. */
export function joinPath(base: string, relative: string): string {
	const parts: string[] = []
	for (const segment of [...base.split('/'), ...relative.split(/[\\/]/)]) {
		if (segment === '' || segment === '.') continue
		if (segment === '..' && parts.length > 0 && parts[parts.length - 1] !== '..') parts.pop()
		else parts.push(segment)
	}
	return parts.join('/')
}
