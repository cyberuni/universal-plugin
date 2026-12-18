/** Holds `schema/extension.schema.json`'s `scripts` property to the rules `parseScriptEntries` applies.
 *  The parser is what the build runs; the schema is what an editor shows an author. This test runs
 *  both over the same entries and requires them to agree on accept/reject, so a form the build reads
 *  (such as `forward`, ADR-0022) cannot be missing from the schema, or the reverse.
 *
 *  Two rules need more than one value to judge, so the schema cannot hold them and they are left out
 *  of the agreement cases: a forwarder's file must be named `<bin>.mjs`, and whether a `package` is the
 *  plugin's own needs its `package.json`. The schema is stricter in two places, each with its own case
 *  below: it refuses a `version` with no `package`, which the build refuses later, once it has read
 *  `package.json`; and it refuses an unknown key on a compiled entry, which the parser ignores. */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { describe, expect, test } from 'vitest'

import { parseScriptEntries } from './scripts.js'

const extensionSchema = JSON.parse(
	fs.readFileSync(
		path.join(path.dirname(fileURLToPath(import.meta.url)), '../../schema/extension.schema.json'),
		'utf8',
	),
) as Record<string, unknown>

// The schema is draft 2020-12, so it needs the validator that knows `dependentRequired`.
const ajv = new Ajv2020({ strict: false, allErrors: true })
const validateExtension = ajv.compile(extensionSchema)

const acceptedBySchema = (output: string, value: unknown) => validateExtension({ scripts: { [output]: value } })
const acceptedByParser = (output: string, value: unknown) => parseScriptEntries({ [output]: value }).errors.length === 0

const fixtures: [string, string, unknown][] = [
	['a source path', 'skills/a/scripts/a.mjs', 'src/a.ts'],
	['{ source }', 'skills/a/scripts/a.mjs', { source: 'src/a.ts' }],
	['{ source, command }', 'skills/a/scripts/a.mjs', { source: 'src/a.ts', command: 'task get' }],
	[
		'{ source, alias, keepNames }',
		'skills/a/scripts/a.mjs',
		{ source: 'src/a.ts', alias: { 'jsonc-parser': 'jsonc-parser/lib/esm/main.js' }, keepNames: true },
	],
	['an output that is not .mjs', 'skills/a/scripts/a.js', 'src/a.ts'],
	['{ source } with an empty source', 'skills/a/scripts/a.mjs', { source: '' }],
	['an object with no source', 'skills/a/scripts/a.mjs', { command: 'task get' }],
	['a blank command', 'skills/a/scripts/a.mjs', { source: 'src/a.ts', command: '  ' }],
	['an alias that is not a string map', 'skills/a/scripts/a.mjs', { source: 'src/a.ts', alias: { a: 1 } }],
	['an alias to an empty string', 'skills/a/scripts/a.mjs', { source: 'src/a.ts', alias: { a: '' } }],
	['a keepNames that is not boolean', 'skills/a/scripts/a.mjs', { source: 'src/a.ts', keepNames: 'yes' }],
	['a number', 'skills/a/scripts/a.mjs', 1],
	['an array', 'skills/a/scripts/a.mjs', ['src/a.ts']],
	['the own forward form', 'skills/a/scripts/demo.mjs', { forward: 'demo' }],
	[
		'the pinned forward form',
		'skills/a/scripts/cyberlegion.mjs',
		{ forward: 'cyberlegion', package: 'cyberlegion', version: '2.2.0' },
	],
	[
		'a pinned prerelease',
		'skills/a/scripts/cli.mjs',
		{ forward: 'cli', package: '@acme/cli', version: '1.0.0-beta.1' },
	],
	['a forward that is not a bin name', 'skills/a/scripts/a b.mjs', { forward: 'a b' }],
	['a forward that is not a string', 'skills/a/scripts/demo.mjs', { forward: 1 }],
	['a forward with a source', 'skills/a/scripts/demo.mjs', { forward: 'demo', source: 'src/a.ts' }],
	['a forward with a command', 'skills/a/scripts/demo.mjs', { forward: 'demo', command: 'demo' }],
	['a forward with keepNames', 'skills/a/scripts/demo.mjs', { forward: 'demo', keepNames: true }],
	['a forward with an empty package', 'skills/a/scripts/demo.mjs', { forward: 'demo', package: '' }],
	['a pinned range', 'skills/a/scripts/demo.mjs', { forward: 'demo', package: 'other', version: '^2.0.0' }],
	['a pinned tag', 'skills/a/scripts/demo.mjs', { forward: 'demo', package: 'other', version: 'latest' }],
]

test.each(fixtures)('the schema agrees with the build on %s', (_label, output, value) => {
	expect(acceptedBySchema(output, value)).toBe(acceptedByParser(output, value))
})

describe('rules only the schema holds', () => {
	test('a version needs a package: only another package is pinned', () => {
		expect(acceptedBySchema('skills/a/scripts/demo.mjs', { forward: 'demo', version: '1.0.0' })).toBe(false)
	})

	test('an unknown key on a compiled entry is a typo the editor flags', () => {
		expect(acceptedBySchema('skills/a/scripts/a.mjs', { source: 'src/a.ts', extra: 1 })).toBe(false)
	})
})
