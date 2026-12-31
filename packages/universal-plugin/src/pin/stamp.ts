import type { PinFs } from './fs.js'
import { extractPins, locatePins } from './pin.js'

type StampStatus = 'pinned' | 'unchanged' | 'skipped'

/** The outcome of resolving one distinct in-scope package's pin against the workspace. */
export interface StampedPin {
	package: string
	current: string
	resolved: string
	status: StampStatus
}

export interface StampResult {
	pins: StampedPin[]
	warnings: string[]
}

export interface StampOptions {
	dryRun?: boolean
	/** Runner word to write on every rewritten reference. Omitted preserves each reference's
	 *  existing runner word (an `npx` ref stays `npx`, an `upx` ref stays `upx`) while still
	 *  re-pinning the version. */
	runner?: 'npx' | 'upx'
}

/** Resolves a package's version from the monorepo workspace — the release-time source of truth
 *  (no network, no registry, no same-major reasoning). `inWorkspace: false` means the package has
 *  no workspace entry (external, e.g. a separate repo's CLI). `inWorkspace: true, version:
 *  undefined` means the package IS a workspace member but its local `package.json` version is
 *  missing or unreadable — a best-effort skip, not an external pin. */
export interface VersionSource {
	resolve(pkg: string): { inWorkspace: false } | { inWorkspace: true; version: string | undefined }
}

/** Rewrites the version of every `npx` or `upx` call of `pkg` in `content` to `next`, whether it
 *  was a concrete version or a placeholder like `<version>` — so every reference to one CLI
 *  converges on the same resolved value. Options before the package are left as written.
 *  `forceRunner` omitted preserves each occurrence's existing runner word (an `npx` reference stays
 *  `npx`, an `upx` reference stays `upx`). */
function rewritePin(content: string, pkg: string, next: string, forceRunner?: 'npx' | 'upx'): string {
	let result = content
	// Last first, so an earlier pin's offsets still hold.
	for (const pin of locatePins(content).reverse()) {
		if (pin.pkg !== pkg || pin.versionEnd === pin.versionStart) continue
		const runner = forceRunner ?? pin.runner
		result =
			result.slice(0, pin.runnerAt) +
			runner +
			result.slice(pin.runnerAt + pin.runner.length, pin.versionStart) +
			next +
			result.slice(pin.versionEnd)
	}
	return result
}

const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---/
const PIN_EXEMPT_PATTERN = /(^|\n)\s*pin-exempt:\s*true\s*(\n|$)/

/** True when a SKILL.md's frontmatter declares `metadata.pin-exempt: true` — its version strings
 *  are documentation/illustration, never rewritten by a stamp. Nesting under `metadata` is not
 *  enforced structurally (no YAML dependency); the key's presence anywhere in the frontmatter block
 *  is the marker. */
export function isPinExempt(skillMdContent: string): boolean {
	const match = skillMdContent.match(FRONTMATTER_PATTERN)
	if (!match) return false
	return PIN_EXEMPT_PATTERN.test(match[1]!)
}

function dirOf(filePath: string): string {
	const idx = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))
	return idx === -1 ? '' : filePath.slice(0, idx)
}

function isUnderExemptDir(filePath: string, exemptDirs: Set<string>): boolean {
	for (const dir of exemptDirs) {
		if (filePath.startsWith(`${dir}/`) || filePath.startsWith(`${dir}\\`)) return true
	}
	return false
}

/** Scans the plugin's skills for `npx <pkg>@<pin>` references and, for each in-scope package that
 *  resolves against the workspace, rewrites every occurrence to that package's local version. A
 *  pin-exempt skill (and every file under its directory) is excluded entirely — never scanned,
 *  never rewritten, never reported. */
export function stampPins(pinFs: PinFs, versionSource: VersionSource, opts: StampOptions = {}): StampResult {
	const files = pinFs.listSkillFiles()
	const contents = new Map<string, string>()
	for (const file of files) contents.set(file, pinFs.readFile(file))

	const exemptDirs = new Set<string>()
	for (const file of files) {
		if (!file.endsWith('/SKILL.md') && !file.endsWith('\\SKILL.md')) continue
		if (isPinExempt(contents.get(file)!)) exemptDirs.add(dirOf(file))
	}

	const inScope = files.filter((file) => !isUnderExemptDir(file, exemptDirs))

	const currentsByPkg = new Map<string, string[]>()
	for (const file of inScope) {
		for (const pin of extractPins(contents.get(file)!)) {
			const list = currentsByPkg.get(pin.pkg) ?? []
			list.push(pin.current)
			currentsByPkg.set(pin.pkg, list)
		}
	}

	const warnings: string[] = []
	const pins: StampedPin[] = []

	for (const [pkg, currents] of currentsByPkg) {
		const current = currents[0]!
		const lookup = versionSource.resolve(pkg)

		if (!lookup.inWorkspace) {
			pins.push({ package: pkg, current, resolved: current, status: 'skipped' })
			continue
		}
		if (lookup.version === undefined) {
			warnings.push(`workspace package "${pkg}" has no readable package.json version — skipped`)
			pins.push({ package: pkg, current, resolved: current, status: 'skipped' })
			continue
		}

		const target = lookup.version
		let changed = false
		for (const file of inScope) {
			const content = contents.get(file)!
			const rewritten = rewritePin(content, pkg, target, opts.runner)
			if (rewritten !== content) {
				changed = true
				contents.set(file, rewritten)
				if (!opts.dryRun) pinFs.writeFile(file, rewritten)
			}
		}

		pins.push({ package: pkg, current, resolved: target, status: changed ? 'pinned' : 'unchanged' })
	}

	return { pins, warnings }
}
