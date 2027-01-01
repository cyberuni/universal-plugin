import { locatePins } from '../pin/pin.js'
import type { StateFile } from '../state/state.js'

export interface SelfUpdateFs {
	globHookFiles(): string[]
	readFile(filePath: string): string
	writeFile(filePath: string, content: string): void
	readGlobalState(): StateFile
	writeGlobalState(state: StateFile): void
}

export interface SelfUpdateResult {
	updatedCount: number
}

/** Moves every `npx universal-plugin@<major>.x.y` pin to `toVersion`, whatever options stand before the
 *  package. Other majors stay, and so does everything but the version. */
function repin(content: string, major: string, toVersion: string): string {
	const sameMajor = new RegExp(`^${major}\\.[0-9]+\\.[0-9]+`)
	let updated = content
	// Last pin first, so the offsets of the earlier ones stay true.
	for (const { runner, pkg, versionStart } of locatePins(content).reverse()) {
		if (runner !== 'npx' || pkg !== 'universal-plugin') continue
		const version = sameMajor.exec(content.slice(versionStart))?.[0]
		if (version === undefined) continue
		updated = updated.slice(0, versionStart) + toVersion + updated.slice(versionStart + version.length)
	}
	return updated
}

export function runSelfUpdate(opts: { toVersion: string; fs: SelfUpdateFs }): SelfUpdateResult {
	const { toVersion, fs } = opts
	const [major] = toVersion.split('.')
	if (!major || !/^\d+$/.test(major)) throw new Error(`Invalid version format: ${toVersion}`)
	let updatedCount = 0
	for (const filePath of fs.globHookFiles()) {
		const content = fs.readFile(filePath)
		const updated = repin(content, major, toVersion)
		if (updated !== content) {
			fs.writeFile(filePath, updated)
			updatedCount++
		}
	}

	const state = fs.readGlobalState()
	const updates = { ...state.uniPluginUpdates }
	delete updates[major!]
	fs.writeGlobalState({ ...state, uniPluginUpdates: updates })

	return { updatedCount }
}
