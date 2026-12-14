import { describe, expect, it } from 'vitest'
import { MANIFEST_FIELD_ORDER, orderManifestFields } from './field-order.js'

describe('orderManifestFields', () => {
	it('puts known fields in the documented order', () => {
		const result = orderManifestFields({
			dependencies: ['a'],
			keywords: ['k'],
			displayName: 'D',
			skills: './skills/',
			license: 'MIT',
			description: 'd',
			version: '1.0.0',
			name: 'n',
		})
		expect(Object.keys(result)).toEqual([
			'name',
			'displayName',
			'version',
			'description',
			'license',
			'keywords',
			'skills',
			'dependencies',
		])
	})

	it('puts unknown fields last, alphabetically', () => {
		const result = orderManifestFields({ zeta: 1, name: 'n', alpha: 2, Beta: 3 })
		expect(Object.keys(result)).toEqual(['name', 'Beta', 'alpha', 'zeta'])
	})

	it('groups vendor-specific fields after components and dependencies', () => {
		const result = orderManifestFields({
			interface: {},
			category: 'c',
			userConfig: {},
			dependencies: [],
			apps: './.app.json',
			name: 'n',
		})
		expect(Object.keys(result)).toEqual(['name', 'apps', 'dependencies', 'userConfig', 'category', 'interface'])
	})

	it('leaves nested key order and values as authored', () => {
		const author = { url: 'u', name: 'a' }
		const result = orderManifestFields({ author, name: 'n' })
		expect(Object.keys(result['author'] as object)).toEqual(['url', 'name'])
		expect(result['author']).toBe(author)
	})

	it('gives the same order whatever order the input has', () => {
		const a = orderManifestFields({ b: 1, name: 'n', skills: 's', a: 2 })
		const b = orderManifestFields({ skills: 's', a: 2, b: 1, name: 'n' })
		expect(Object.keys(a)).toEqual(Object.keys(b))
	})

	it('lists each known field once', () => {
		expect(new Set(MANIFEST_FIELD_ORDER).size).toBe(MANIFEST_FIELD_ORDER.length)
	})
})
