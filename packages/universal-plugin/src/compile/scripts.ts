/** Compiled skill scripts (issue #177) — the rules, with no I/O.
 *
 *  A skill does not always travel with its package. pnpm links or copies each skill folder on its own
 *  into an agent's skill directory, and a plugin cache keeps only what the plugin ships, so a script
 *  that reaches back into the package (`../../../../bin/cli.mjs`) finds nothing. The build therefore
 *  compiles each declared entry into one self-contained `.mjs` inside the skill: the source, its tests
 *  and stories stay in the package, and the skill gets only the built file.
 *
 *  Each compiled file starts with a header that names its source and embeds the script's data: the
 *  package and bin that ship it, the plugin version, and the command map — every declared command
 *  path and the entry that runs it — so a script can render a reference to another command as a
 *  command line it can run. */

/** One declared entry: where the compiled file goes and what it is compiled from, both relative to
 *  the plugin root. `command` is the CLI command path the entry runs (`plugin build`), when it runs
 *  one. `alias` and `keepNames` are the bundle options an entry can set (issue #187). */
export interface ScriptEntry extends ScriptBundleOptions {
	output: string
	source: string
	command?: string
}

/** The bundle options an entry can set.
 *
 *  - `alias` maps an import specifier to the one the bundle resolves instead: a package
 *    (`jsonc-parser/lib/esm/main.js`) or a path relative to the plugin root (`./src/shim.ts`).
 *  - `keepNames` keeps the `name` of functions and classes, for code that reads it at run time. */
export interface ScriptBundleOptions {
	alias?: Record<string, string>
	keepNames?: boolean
}

/** The data every compiled script carries, read at run time from `globalThis[SCRIPT_GLOBAL]`. */
export interface ScriptData {
	/** The npm package that ships the plugin; `null` when the plugin ships to no package. */
	package: string | null
	/** The package's bin name, for `pnpm exec <bin>`; `null` when it declares none. */
	bin: string | null
	/** The plugin version, from the canonical `plugin.json` — never from `package.json` (#179). Absent,
	 *  not `null`, in an eval fixture (see `isEvalFixture`), which no release should change. */
	version?: string | null
	/** This script's own path, relative to the plugin root. */
	entry: string
	/** Command path → the entry that runs it, relative to the plugin root. */
	commands: Record<string, string>
	/** Set on a CLI forwarder (ADR-0022): `own` when it forwards to the plugin's own package, whose
	 *  version `plugin version` stamps; `pinned` when it forwards to another package at the version its
	 *  entry pins, which no stamp moves. */
	forward?: 'own' | 'pinned'
}

/** One declared CLI forwarder (ADR-0022): the output path, named `<bin>.mjs`, and the CLI it forwards
 *  to. `package` and `version` are set only for a CLI of another package, which pins its version. */
export interface ForwardEntry {
	output: string
	bin: string
	package?: string
	version?: string
}

/** The global the header assigns the script data to. Framework-neutral: a script's own code, or the
 *  library it inlines, reads it; universal-plugin depends on neither. */
export const SCRIPT_GLOBAL = '__SKILL_SCRIPT__'

/** The size above which a compiled script should not be committed into a skill. Over it, the skill
 *  should run the CLI through a forwarder instead (ADR-0022). */
export const SIZE_BUDGET_BYTES = 150 * 1024

const HEADER_PREFIX = '// Compiled by `universal-plugin plugin build` from '
const DATA_PREFIX = `globalThis.${SCRIPT_GLOBAL} = `

/** Whether an output is a skill's test fixture (`skills/<skill>/evals/**`) rather than a command it
 *  ships. A compiled fixture embeds no version: an eval runner that hashes its files would otherwise
 *  see every case that uses one as changed by a release that changed nothing else. */
export function isEvalFixture(output: string): boolean {
	return /^skills\/[^/]+\/evals\//.test(output)
}

/** A declared entry the parser refused: its output as declared, and what it names as its source. */
export interface RejectedEntry {
	output: string
	source: string
}

/** Reads the `scripts` declaration of the canonical manifest's extension: a map from output path to
 *  either a source path or `{ source, command? }`. A malformed declaration or entry is an error, never
 *  a silent skip — a script the author declared and the build dropped is a skill that breaks later.
 *  Each refused entry is also listed in `rejected`, so the build reports it as a failed row (#304). */
export function parseScriptEntries(declaration: unknown): {
	entries: ScriptEntry[]
	forwards: ForwardEntry[]
	rejected: RejectedEntry[]
	errors: string[]
} {
	if (declaration === undefined) return { entries: [], forwards: [], rejected: [], errors: [] }
	if (declaration === null || typeof declaration !== 'object' || Array.isArray(declaration)) {
		return {
			entries: [],
			forwards: [],
			rejected: [],
			errors: ['scripts is not a map from output path to source — no script was compiled'],
		}
	}
	const entries: ScriptEntry[] = []
	const forwards: ForwardEntry[] = []
	const rejected: RejectedEntry[] = []
	const errors: string[] = []
	for (const [output, value] of Object.entries(declaration as Record<string, unknown>)) {
		const isForward = value !== null && typeof value === 'object' && !Array.isArray(value) && 'forward' in value
		const entry = isForward ? parseForward(output, value as Record<string, unknown>) : parseEntry(output, value)
		if (typeof entry === 'string') {
			errors.push(entry)
			rejected.push({ output, source: declaredSource(value, isForward) })
		} else if ('bin' in entry) forwards.push(entry)
		else entries.push(entry)
	}
	const commands = new Map<string, string>()
	for (const entry of entries) {
		if (entry.command === undefined) continue
		const other = commands.get(entry.command)
		if (other !== undefined) {
			errors.push(`scripts "${other}" and "${entry.output}" both declare the command "${entry.command}"`)
		}
		commands.set(entry.command, entry.output)
	}
	return { entries, forwards, rejected, errors }
}

/** What a refused entry names as its source, for its row: `forward <bin>` or the source path. */
function declaredSource(value: unknown, isForward: boolean): string {
	if (typeof value === 'string') return value
	const record = value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {}
	const named = isForward ? record['forward'] : record['source']
	if (typeof named !== 'string') return isForward ? 'forward' : ''
	return isForward ? `forward ${named}` : named
}

/** A `{ "forward": "<bin>" }` entry, or `{ "forward", "package", "version" }` for another package's
 *  CLI. Whether `<bin>` is the own package's bin is the caller's to check: it needs `package.json`. */
function parseForward(output: string, value: Record<string, unknown>): ForwardEntry | string {
	const normalized = normalizeRelative(output)
	if (normalized === null) return `scripts "${output}" is not a path inside the plugin`
	const { forward, package: pkg, version, ...rest } = value
	if (typeof forward !== 'string' || !/^[\w@.-][\w.-]*$/.test(forward)) {
		return `scripts "${output}" has a forward that is not a bin name`
	}
	const extra = Object.keys(rest)
	if (extra.length > 0) {
		return `scripts "${output}" forwards to ${forward} and takes no ${extra.join(', ')}: a forwarder is written, not compiled`
	}
	if (normalized.split('/').pop() !== `${forward}.mjs`) {
		return `scripts "${output}" forwards to ${forward}, so it must be named ${forward}.mjs`
	}
	if (pkg !== undefined && (typeof pkg !== 'string' || pkg.length === 0)) {
		return `scripts "${output}" has a package that is not a package name`
	}
	if (version !== undefined && (typeof version !== 'string' || !EXACT_VERSION.test(version))) {
		return `scripts "${output}" has a version that is not an exact version`
	}
	return {
		output: normalized,
		bin: forward,
		...(pkg === undefined ? {} : { package: pkg }),
		...(version === undefined ? {} : { version }),
	}
}

const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/

function parseEntry(output: string, value: unknown): ScriptEntry | string {
	const normalized = normalizeRelative(output)
	if (normalized === null) return `scripts "${output}" is not a path inside the plugin`
	if (!normalized.endsWith('.mjs')) return `scripts "${output}" must name a .mjs file`
	if (typeof value === 'string') return { output: normalized, source: value }
	if (value === null || typeof value !== 'object' || Array.isArray(value)) {
		return `scripts "${output}" must map to a source path or { source, command }`
	}
	const { source, command, alias, keepNames } = value as Record<string, unknown>
	if (typeof source !== 'string' || source.length === 0) return `scripts "${output}" has no source`
	if (command !== undefined && (typeof command !== 'string' || command.trim().length === 0)) {
		return `scripts "${output}" has a command that is not a command path`
	}
	if (alias !== undefined && !isStringMap(alias)) {
		return `scripts "${output}" has an alias that is not a map from import specifier to replacement`
	}
	if (keepNames !== undefined && typeof keepNames !== 'boolean') {
		return `scripts "${output}" has a keepNames that is not true or false`
	}
	return {
		output: normalized,
		source,
		...(command === undefined ? {} : { command: command.trim().split(/\s+/).join(' ') }),
		...(alias === undefined ? {} : { alias }),
		...(keepNames === undefined ? {} : { keepNames }),
	}
}

function isStringMap(value: unknown): value is Record<string, string> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
	return Object.entries(value).every(([k, v]) => k.length > 0 && typeof v === 'string' && v.length > 0)
}

/** A `/`-separated path relative to the plugin root, without `./`; `null` when it is absolute or
 *  climbs out of the root. */
function normalizeRelative(p: string): string | null {
	if (p.startsWith('/') || /^[a-z]:/i.test(p)) return null
	const segments: string[] = []
	for (const segment of p.split(/[\\/]/)) {
		if (segment === '' || segment === '.') continue
		if (segment !== '..') segments.push(segment)
		else if (segments.length === 0) return null
		else segments.pop()
	}
	return segments.length === 0 ? null : segments.join('/')
}

/** The command map every compiled script carries, sorted so the header is stable. */
export function commandMap(entries: ScriptEntry[]): Record<string, string> {
	const map: Record<string, string> = {}
	for (const entry of [...entries].sort((a, b) => (a.command ?? '').localeCompare(b.command ?? ''))) {
		if (entry.command !== undefined) map[entry.command] = entry.output
	}
	return map
}

/** The bin name `pnpm exec` runs: the one bin, else the bin named after the package, else the first.
 *  A string `bin` is named after the package, without its scope. */
export function binName(packageJson: Record<string, unknown> | null): string | null {
	if (packageJson === null) return null
	const name = typeof packageJson['name'] === 'string' ? packageJson['name'] : null
	const unscoped = name?.replace(/^@[^/]+\//, '') ?? null
	const bin = packageJson['bin']
	if (typeof bin === 'string') return unscoped
	if (bin === null || typeof bin !== 'object') return null
	const names = Object.keys(bin)
	if (names.length === 0) return null
	return names.find((n) => n === unscoped) ?? names[0]!
}

/** The compiled file: a hashbang when the code has one, the header, then the code. */
export function composeScript(code: string, entry: ScriptEntry, data: ScriptData): string {
	const hashbang = code.startsWith('#!') ? code.slice(0, code.indexOf('\n') + 1) : ''
	const body = hashbang ? code.slice(hashbang.length) : code
	const header = `${HEADER_PREFIX}${entry.source}. Edit the source, not this file.\n${DATA_PREFIX}${JSON.stringify(data)};\n`
	return `${hashbang}${header}${body.endsWith('\n') ? body : `${body}\n`}`
}

/** The script data a compiled file embeds; `null` when the file carries no header. */
export function embeddedData(content: string): ScriptData | null {
	for (const line of content.split('\n', 4)) {
		if (!line.startsWith(DATA_PREFIX)) continue
		try {
			return JSON.parse(line.slice(DATA_PREFIX.length).replace(/;$/, '')) as ScriptData
		} catch {
			return null
		}
	}
	return null
}

/** How the file on disk compares with the freshly compiled one.
 *
 *  - `unchanged` — identical.
 *  - `missing` — no file on disk.
 *  - `version` — only the embedded version differs. That is version drift, which `publish
 *    check-version` reports; the source is current.
 *  - `stale` — anything else differs: the source, its imports, or the command map moved on. */
export type ScriptComparison = 'unchanged' | 'missing' | 'version' | 'stale'

export function compareScript(existing: string | null, compiled: string): ScriptComparison {
	if (existing === null) return 'missing'
	if (existing === compiled) return 'unchanged'
	const expected = embeddedData(compiled)
	// With no version to stamp, any difference is one the build has to write.
	if (expected === null || expected.version === undefined) return 'stale'
	return stampScript(existing, expected.version) === compiled ? 'version' : 'stale'
}

/** The compiled file with `version` written into its header, and nothing else changed — the stamp
 *  `plugin version` applies (#179). `null` when the file carries no header or already holds it. */
export function stampScript(content: string, version: string | null): string | null {
	const data = embeddedData(content)
	// A forwarder to another package keeps the version its entry pins (ADR-0022 §5), and a script
	// compiled with no version, such as an eval fixture, gets none.
	if (data === null || data.version === undefined || data.version === version || data.forward === 'pinned') return null
	return content.replace(
		`${DATA_PREFIX}${JSON.stringify(data)};`,
		`${DATA_PREFIX}${JSON.stringify({ ...data, version })};`,
	)
}

/** A warning when a compiled script is over the budget; `null` within it. */
export function sizeWarning(output: string, bytes: number, bin: string | null): string | null {
	if (bytes <= SIZE_BUDGET_BYTES) return null
	const kb = (n: number) => `${Math.round(n / 1024)} KB`
	const forward = bin === null ? '{ "forward": "<bin>" }' : `{ "forward": "${bin}" }`
	return `${output} is ${kb(bytes)}, over the ${kb(SIZE_BUDGET_BYTES)} budget for a compiled skill script — have the skill run the CLI through a forwarder instead: declare ${forward} in the scripts extension (ADR-0022)`
}

/** Compiles one entry into a single self-contained ES module, with the bundle options the entry
 *  sets. Implemented by an adapter (rolldown); rejects when the entry cannot be made self-contained. */
export interface ScriptCompiler {
	compile(sourcePath: string, root: string, options?: ScriptBundleOptions): Promise<string>
}
