/** The order `plugin build` writes a derived vendor manifest's top-level fields in (issue #338), in
 *  the manner of sort-package-json: known fields in a fixed, readable order, grouped, then every other
 *  field alphabetically. The user-facing list lives in `apps/web/src/content/docs/cli/build.md`
 *  ("Field order in vendor manifests"); keep the two in step. */
export const MANIFEST_FIELD_ORDER: readonly string[] = [
	// Identity
	'$schema',
	'name',
	'displayName',
	'version',
	'description',
	// Provenance
	'author',
	'homepage',
	'repository',
	'license',
	'keywords',
	// Components
	'skills',
	'commands',
	'agents',
	'rules',
	'hooks',
	'mcpServers',
	'lspServers',
	'outputStyles',
	'themes',
	'channels',
	'monitors',
	'apps',
	// Dependencies
	'dependencies',
	// Vendor-specific, grouped by vendor: Claude Code
	'settings',
	'userConfig',
	// Cursor
	'publisher',
	'logo',
	'category',
	'tags',
	'minClientVersions',
	'variables',
	// Codex
	'interface',
]

const RANK = new Map(MANIFEST_FIELD_ORDER.map((field, i) => [field, i]))

/** A copy of `manifest` with its top-level fields in {@link MANIFEST_FIELD_ORDER}, unknown fields
 *  last in code-point order. Values, nested objects' key order included, are left as they are. */
export function orderManifestFields(manifest: Record<string, unknown>): Record<string, unknown> {
	const keys = Object.keys(manifest)
	const known = keys.filter((key) => RANK.has(key)).sort((a, b) => (RANK.get(a) ?? 0) - (RANK.get(b) ?? 0))
	const unknown = keys.filter((key) => !RANK.has(key)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
	const ordered: Record<string, unknown> = {}
	for (const key of [...known, ...unknown]) ordered[key] = manifest[key]
	return ordered
}
