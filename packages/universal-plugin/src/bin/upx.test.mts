import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

// The deprecated `upx` bin re-exports `@cyberuni/upx`; these check the runner still runs through it.
const bin = path.resolve('bin/upx.mjs')

let root: string

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), 'upx-bin-'))
	const pkg = path.join(root, 'node_modules', 'upx-fixture')
	fs.mkdirSync(pkg, { recursive: true })
	fs.writeFileSync(
		path.join(pkg, 'package.json'),
		JSON.stringify({ name: 'upx-fixture', version: '1.2.3', bin: 'cli.js' }),
	)
	fs.writeFileSync(
		path.join(pkg, 'cli.js'),
		'#!/usr/bin/env node\nprocess.stdout.write(process.argv.slice(2).join(" "))\nprocess.exit(3)\n',
		{ mode: 0o755 },
	)
})

afterEach(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

function upx(...args: string[]) {
	return spawnSync(process.execPath, [bin, ...args], {
		cwd: root,
		encoding: 'utf8',
		env: { ...process.env, NODE_NO_WARNINGS: '1' },
	})
}

test('runs an installed package that satisfies the range, passing args and exit code through', () => {
	const result = upx('upx-fixture@^1', '--flag', 'value')
	expect(result.stdout).toBe('--flag value')
	expect(result.stderr).toBe('')
	expect(result.status).toBe(3)
})

test('exits 127 under --local-only when nothing installed satisfies the range', () => {
	const result = upx('--local-only', 'upx-fixture@^2')
	expect(result.status).toBe(127)
})

test('prints the deprecation notice naming @cyberuni/upx on --help', () => {
	const result = upx('--help')
	expect(result.stderr).toMatch(/deprecated/)
	expect(result.stderr).toMatch(/npm i -g @cyberuni\/upx/)
})
