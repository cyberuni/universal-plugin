/** A `npx <pkg>@<pin>` or `upx <pkg>@<pin>` reference detected in a skill file. */
export interface Pin {
	pkg: string
	current: string
	file: string
	/** Which runner word this reference used — `npx` or `upx`. */
	runner: 'npx' | 'upx'
}

/** The words that mean "fetch and run this package". Stated once: the skill-prose reader below and
 *  the argv matcher used for `mcpServers` invocations must agree on what a runner is. */
const RUNNERS = 'npx|upx'
/** Characters a package specifier may carry, scope included. */
const PACKAGE_CHARS = '@a-z0-9/._-'

/** Runner options that take no value: npm's boolean configs and their short forms, as `npx` itself
 *  reads them (`npm/bin/npx-cli.js`), plus `upx --local-only`. Every `--no-<name>` is one too.
 *  Any other option written without `=` takes the next word as its value, which is also how `npx`
 *  reads it — so an option this list does not know never has its value mistaken for the package. */
const SWITCHES = new Set(
	[
		'a all allow-same-version allow-scripts-pending allow-scripts-pin audit bin-links browser bypass-2fa color',
		'commit-hooks dangerously-allow-all-scripts description dev diff-ignore-all-space diff-name-only',
		'diff-no-prefix diff-text dry-run engine-strict expect-results f force foreground-scripts',
		'format-package-lock fund g git-tag-version global global-style h help if-present ignore-scripts',
		'include-attestations include-staged include-workspace-root init-private install-links json l',
		'legacy-bundling legacy-peer-deps link long offline omit-lockfile-registry-resolved optional',
		'package-lock package-lock-only parseable prefer-dedupe prefer-offline prefer-online production',
		'progress provenance read-only rebuild-bundle save save-bundle save-dev save-exact save-optional',
		'save-peer save-prod shrinkwrap sign-git-commit sign-git-tag strict-allow-scripts strict-peer-deps',
		'strict-ssl timing unicode update-notifier usage v version versions workspaces workspaces-update y yes',
		// Short forms, and the shorthands npm expands to a whole `--option=value`.
		'? B D E H O P S d dd ddd desc enjoy-by iwr local local-only n porcelain q quiet readonly s silent verbose ws',
	]
		.join(' ')
		.split(' '),
)
/** With one of these, the words after the options are the command to run, not a package to fetch: the
 *  package, when there is one, is the option's value. */
const COMMAND_OPTIONS = new Set(['package', 'p', 'call', 'c'])

/** The index of the package specifier among a runner's arguments: the first word that is neither an
 *  option nor an option's value. Null when the arguments name no package that way. */
function specifierIndex(args: readonly unknown[]): number | null {
	for (let i = 0; i < args.length; i++) {
		const arg = args[i]
		if (typeof arg !== 'string') continue
		if (arg === '--') return i + 1 < args.length ? i + 1 : null
		if (!arg.startsWith('-')) return i
		const name = arg.replace(/^-+/, '').split('=')[0]!
		if (COMMAND_OPTIONS.has(name)) return null
		if (arg.includes('=') || SWITCHES.has(name) || name.startsWith('no-')) continue
		const next = args[i + 1]
		// As `npx` does, an option it does not know leaves a following option alone.
		if (typeof next === 'string' && !next.startsWith('-')) i++
	}
	return null
}

/** One shell word of skill prose. Quotes, `<placeholders>` and `$(…)` keep their spaces inside the
 *  word, so an option's value stays one word. */
const WORD = /(?:"[^"\n]*"|'[^'\n]*'|<[^<>\n]*>|\$\([^()\n]*\)|[^\s"'`<])+/y
const GAP = /(?:\s|\\\r?\n)+/y
const RUNNER_IN_TEXT = new RegExp(`(${RUNNERS})(?=\\s)`, 'g')
const PINNED_WORD = new RegExp(`^([${PACKAGE_CHARS}]+)@(\\S)`)
const RUNNER_WORD = new RegExp(`^(?:${RUNNERS})$`)
const PACKAGE_TOKEN = new RegExp(`^[${PACKAGE_CHARS}]+$`)

/** A pin and where it sits in the text it was read from. */
export interface LocatedPin extends Omit<Pin, 'file'>, Pick<RunnerCall, 'options'> {
	/** Offset of the runner word. */
	runnerAt: number
	/** The span a re-pin replaces: the version, up to a space, backtick, quote, or paren. */
	versionStart: number
	versionEnd: number
}

function matchAt(pattern: RegExp, text: string, at: number): string | undefined {
	pattern.lastIndex = at
	return pattern.exec(text)?.[0]
}

/** A runner call in skill prose that names a package, pinned or not. */
export interface RunnerCall {
	runner: Pin['runner']
	/** Offset of the runner word. */
	runnerAt: number
	/** The words between the runner and the package: its options and their values. */
	options: string[]
	/** Offset of the package specifier. */
	specifierAt: number
	/** The package specifier as one shell word. */
	specifier: string
}

/** Every runner call in `text` that names a package. The one reader of skill prose, so that no two
 *  callers can disagree on which word is the package. */
export function locateRunnerCalls(text: string): RunnerCall[] {
	const calls: RunnerCall[] = []
	for (const match of text.matchAll(RUNNER_IN_TEXT)) {
		const words: { text: string; at: number }[] = []
		let at = match.index + match[0].length
		for (;;) {
			const gap = matchAt(GAP, text, at)
			const word = gap === undefined ? undefined : matchAt(WORD, text, at + gap.length)
			if (gap === undefined || word === undefined) break
			words.push({ text: word, at: at + gap.length })
			at += gap.length + word.length
			// Stop once the specifier is in hand; the rest belongs to the package's own CLI.
			if (specifierIndex(words.map((w) => w.text)) !== null) break
		}
		const index = specifierIndex(words.map((w) => w.text))
		const specifier = index === null ? undefined : words[index]
		if (index === null || !specifier) continue
		calls.push({
			runner: match[1] as Pin['runner'],
			runnerAt: match.index,
			options: words.slice(0, index).map((w) => w.text),
			specifierAt: specifier.at,
			specifier: specifier.text,
		})
	}
	return calls
}

/** Every pinned runner call in `text`, with its position. Detection and rewriting both go through it,
 *  so they cannot disagree on what a pin is. */
export function locatePins(text: string): LocatedPin[] {
	const pins: LocatedPin[] = []
	for (const { runner, runnerAt, options, specifierAt, specifier } of locateRunnerCalls(text)) {
		// The version is read from the text, not the word: a placeholder or a trailing quote ends a
		// word differently than it ends a version.
		const found = PINNED_WORD.exec(text.slice(specifierAt, specifierAt + specifier.length + 1))
		if (!found) continue
		const pkg = found[1]!
		const versionStart = specifierAt + pkg.length + 1
		const current = /\S*/.exec(text.slice(versionStart))![0]
		const version = /^[^\s`'")]*/.exec(current)![0]
		pins.push({
			pkg,
			current: current.replace(/[`'")]+$/, ''),
			runner,
			runnerAt,
			options,
			versionStart,
			versionEnd: versionStart + version.length,
		})
	}
	return pins
}

export function extractPins(text: string): Pin[] {
	return locatePins(text).map(({ pkg, current, runner }) => ({ pkg, current, file: '', runner }))
}

/** True when `command` invokes a package runner, and so carries a package specifier in its argv. */
export function isPackageRunner(command: unknown): boolean {
	return typeof command === 'string' && RUNNER_WORD.test(command)
}

/** Splits a package specifier token into its name and, when present, its version. A leading `@` is
 *  the scope separator, never the version one. */
export function splitSpecifier(token: string): { pkg: string; version?: string } {
	const at = token.lastIndexOf('@')
	if (at <= 0) return { pkg: token }
	return { pkg: token.slice(0, at), version: token.slice(at + 1) }
}

export interface PinnedArgs {
	args: unknown[]
	pkg: string
	/** The version the argv already carried, when it carried one. */
	previous?: string
}

/** Rewrites the package specifier in a runner's argv to `<pkg>@<version>`. The specifier is the
 *  first argument that is neither a runner option nor an option's value. Returns null when the argv
 *  carries none. Every other argument is carried through exactly as authored — this rewrites one
 *  slot, not the argv. */
export function pinRunnerArgs(args: readonly unknown[], version: string): PinnedArgs | null {
	const index = specifierIndex(args)
	if (index === null) return null
	const arg = args[index]
	if (typeof arg !== 'string' || !PACKAGE_TOKEN.test(arg)) return null
	const { pkg, version: previous } = splitSpecifier(arg)
	const next = [...args]
	next[index] = `${pkg}@${version}`
	return previous === undefined ? { args: next, pkg } : { args: next, pkg, previous }
}

/** The canonical opt-in marker on an `mcpServers` entry: "this package is the plugin's own, stamp
 *  the plugin's version onto it". It stays on the authored entry, so the next `plugin version` finds
 *  it again, and is stripped from everything derived — it is never part of a vendor's schema. */
const PIN_MARKER = 'pinToPluginVersion'

export interface McpPinNote {
	server: string
	/** Why a marked entry could not be stamped. */
	kind: 'not-a-runner' | 'no-specifier'
}

export interface McpStampResult {
	/** The servers map with every marked entry stamped; the markers stay. */
	servers: Record<string, unknown>
	/** True when any entry's specifier moved. */
	changed: boolean
	notes: McpPinNote[]
}

function isEntry(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/** Stamps `version` onto every authored `mcpServers` entry that opts in with {@link PIN_MARKER}.
 *  Pure: the caller decides where the result is written.
 *
 *  Opt-in is required and a name match is never used — a plugin may publish its server under a
 *  package name that is not the plugin's, and an unrelated `npx -y widget-cli` must never be
 *  stamped with this plugin's version. */
export function stampMcpServers(servers: Record<string, unknown>, version: string): McpStampResult {
	const out: Record<string, unknown> = {}
	const notes: McpPinNote[] = []
	let changed = false

	for (const [server, entry] of Object.entries(servers)) {
		if (!isEntry(entry) || entry[PIN_MARKER] !== true) {
			out[server] = entry
			continue
		}
		if (!isPackageRunner(entry['command'])) {
			notes.push({ server, kind: 'not-a-runner' })
			out[server] = entry
			continue
		}
		const args = entry['args']
		const pinned = Array.isArray(args) ? pinRunnerArgs(args, version) : null
		if (!pinned) {
			notes.push({ server, kind: 'no-specifier' })
			out[server] = entry
			continue
		}
		if (pinned.previous !== version) changed = true
		out[server] = { ...entry, args: pinned.args }
	}

	return { servers: out, changed, notes }
}

/** The plugin's version as each marked `mcpServers` entry carries it, for the drift check. An entry
 *  whose specifier carries no version is listed with `undefined`. */
export function markedMcpVersions(servers: Record<string, unknown>): { server: string; version?: string }[] {
	const found: { server: string; version?: string }[] = []
	for (const [server, entry] of Object.entries(servers)) {
		if (!isEntry(entry) || entry[PIN_MARKER] !== true || !isPackageRunner(entry['command'])) continue
		const args = entry['args']
		const pinned = Array.isArray(args) ? pinRunnerArgs(args, '') : null
		if (pinned) found.push(pinned.previous === undefined ? { server } : { server, version: pinned.previous })
	}
	return found
}

export interface McpStripResult {
	servers: Record<string, unknown>
	/** True when a marker was stripped — the derived form then differs from the authored one and has
	 *  to be delivered rather than pointed at. */
	changed: boolean
}

/** Strips {@link PIN_MARKER} from every entry, for the derived manifests. The version the entry
 *  carries is copied as authored: `plugin version` stamped it, and a build never decides one. */
export function stripPinMarkers(servers: Record<string, unknown>): McpStripResult {
	const out: Record<string, unknown> = {}
	let changed = false
	for (const [server, entry] of Object.entries(servers)) {
		if (!isEntry(entry) || !(PIN_MARKER in entry)) {
			out[server] = entry
			continue
		}
		const { [PIN_MARKER]: _marker, ...rest } = entry
		out[server] = rest
		changed = true
	}
	return { servers: out, changed }
}
