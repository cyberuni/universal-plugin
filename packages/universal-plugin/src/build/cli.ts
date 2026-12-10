import * as path from 'node:path'

import { Command, Option } from 'commander'

import { ROOT_OPTION, resolveRoot } from '../cli-options.js'
import { compileScripts, uncheckedScripts } from '../compile/compile.js'
import { rolldownCompiler } from '../compile/rolldown.js'
import { output } from '../output.js'
import { type BuildResult, behindDerivedFiles, buildPlugin, type VendorRow } from './build.js'

// When nothing was derived, the natural follow-up is the skill that can say why (AXI #9, issue #61).
const NEXT_STEP_NOTHING_BUILT = '→ /universal-plugin:doctor-universal-plugin — diagnose why nothing is declared\n'
const NEXT_STEP_BUILT = '→ /universal-plugin:doctor-universal-plugin — check the built manifests against plugin.json\n'

/** Every hint names a command that exists today: an agent that follows a hint into
 *  `unknown command` is at a dead end (issue #80). A refreshed catalog is checked by
 *  `marketplace validate`, pointed at the repository the catalog lives in. */
function nextStep(result: BuildResult, cwd: string): string {
	if (result.vendors.length === 0) return NEXT_STEP_NOTHING_BUILT
	if (result.catalogRoot === undefined) return NEXT_STEP_BUILT
	const relative = path.relative(cwd, result.catalogRoot)
	const quoted = /\s/.test(relative) ? JSON.stringify(relative) : relative
	const root = relative === '' ? '' : ` --root ${quoted}`
	return `→ universal-plugin marketplace validate${root}\n`
}

interface BuildCliOptions {
	vendor?: string
	dryRun?: boolean
	check?: boolean
	verbose?: boolean
	clean?: boolean
	strictDependencies?: boolean
	root?: string
}

export function buildCommand(): Command {
	const cmd = new Command('build').description('Generate vendor manifests from plugin.json')

	cmd
		.option('--vendor <id>', 'Build only the named vendor')
		.option('--dry-run', 'Print what would be written without writing')
		.option(
			'--check',
			'Write nothing; exit 1 when a vendor manifest, catalog, or compiled script is missing or stale, or a script is on another version',
		)
		.option('--verbose', 'Print field-by-field transformation decisions')
		.option('--clean', 'Delete generated manifests before building')
		.option('--strict-dependencies', 'Fail when a refreshed catalog cannot resolve a declared dependency')
		.option('--format <format>', 'Output format: json or toon (default: toon)')
		.addOption(new Option('--json').hideHelp())
		.addOption(ROOT_OPTION)
		.addHelpText('after', '\nExample:\n  $ universal-plugin plugin build --vendor claude-code\n')
		.action(async (opts: BuildCliOptions) => {
			try {
				const root = resolveRoot(opts.root)
				// `--check` is a dry run that fails on a derived file or script that is behind, for CI
				// (issue #191); `--dry-run` alone stays a report that exits 0.
				const dryRun = opts.dryRun || opts.check
				const result = buildPlugin(root, {
					vendor: opts.vendor,
					dryRun,
					verbose: opts.verbose,
					clean: opts.clean,
				})
				// Script entries are vendor-neutral, so `--vendor` does not narrow them.
				const scripts = await compileScripts(root, { dryRun }, rolldownCompiler)
				// A plugin whose compiled scripts nothing checks ships a stale one unnoticed (issue #334).
				const unchecked = uncheckedScripts(root)
				const warnings = [...result.warnings, ...scripts.warnings, ...(unchecked === null ? [] : [unchecked])]

				for (const warning of warnings) {
					process.stderr.write(`warn: ${warning}\n`)
				}

				const { built, skipped, canonical } = result.summary
				// A failed script row is a failure like a failed vendor row: the summary counts both (issue #295).
				const failed = result.summary.failed + scripts.summary.failed
				const jsonResult = {
					built: result.rows.filter((r) => r.status === 'built'),
					skipped: result.rows.filter((r) => r.status === 'skipped'),
					failed: result.rows.filter((r) => r.status === 'failed'),
					canonical: result.rows.filter((r) => r.status === 'canonical'),
					catalogs: result.catalogs,
					scripts: scripts.rows,
					dependencyIssues: result.dependencyIssues,
					summary: { ...result.summary, failed },
					warnings,
				}
				const counts = `built ${built}, skipped ${skipped}, failed ${failed}`
				const catalogSummary = result.catalogs.length > 0 ? `, catalogs ${result.catalogs.length}` : ''
				const scriptSummary = scripts.rows.length > 0 ? `, scripts ${scripts.rows.length}` : ''
				output(jsonResult, {
					// A dry run also says whether each built vendor's derived files match what it would write.
					vendors: result.rows.map((r: VendorRow) => ({
						vendor: r.vendor,
						path: r.path,
						status: r.status,
						...(dryRun && { content: r.content ?? '-' }),
					})),
					catalogs: result.catalogs.map((r) => ({ path: r.path, status: r.status })),
					...(scripts.rows.length > 0 && { scripts: scripts.rows.map((r) => ({ path: r.path, status: r.status })) }),
					summary:
						(canonical > 0 ? `${counts}, served by plugin.json ${canonical}` : counts) + catalogSummary + scriptSummary,
				})

				process.stderr.write(nextStep(result, process.cwd()))
				if (failed > 0) process.exitCode = 1
				const behindDerived = opts.check ? behindDerivedFiles(result) : []
				if (behindDerived.length > 0) {
					const named = behindDerived.map((f) => `${f.path} (${f.status})`)
					process.stderr.write(
						`error: ${named.length} derived ${named.length === 1 ? 'file is' : 'files are'} behind plugin.json: ${named.join(', ')} — run "universal-plugin plugin build" and commit the result (--check)\n`,
					)
					process.exitCode = 1
				}
				if (opts.check && scripts.summary.behind > 0) {
					const behind = scripts.rows
						.filter((r) => r.status === 'missing' || r.status === 'stale' || r.status === 'version')
						.map((r) => `${r.path} (${r.status})`)
					process.stderr.write(
						`error: ${behind.length} compiled ${behind.length === 1 ? 'script is' : 'scripts are'} behind: ${behind.join(', ')} — run "universal-plugin plugin build" and commit the result (--check)\n`,
					)
					process.exitCode = 1
				}
				// The issues were already printed as warnings; strict mode only changes what they cost.
				if (opts.strictDependencies && result.dependencyIssues.length > 0) {
					process.stderr.write(
						`error: ${result.dependencyIssues.length} declared ${result.dependencyIssues.length === 1 ? 'dependency' : 'dependencies'} cannot be resolved through the refreshed catalogs (--strict-dependencies)\n`,
					)
					process.exitCode = 1
				}
			} catch (err) {
				process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
				process.exit(1)
			}
		})

	return cmd
}
