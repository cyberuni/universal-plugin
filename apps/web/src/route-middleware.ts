import { defineRouteMiddleware } from '@astrojs/starlight/route-data'

/**
 * Prefix root-relative hero action links with the site's base path.
 *
 * Starlight renders hero action links as written, unlike sidebar `slug:` entries, so a link written
 * with the main base breaks in a PR preview, which is served under another base. Content writes the
 * link without any base (`/cli/overview/`) and this adds the one the build runs under.
 */
export const onRequest = defineRouteMiddleware((context) => {
	const hero = context.locals.starlightRoute.entry.data.hero
	if (!hero) return
	const base = import.meta.env.BASE_URL.replace(/\/$/, '')
	for (const action of hero.actions) {
		if (action.link.startsWith('/') && !action.link.startsWith('//')) action.link = `${base}${action.link}`
	}
})
