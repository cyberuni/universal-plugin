---
name: deploy
description: Use this skill when the user wants to deploy the site.
---

# Deploy

1. Lint the sources: `npx eslint@9.1.0 src`
2. Lint the tools with the tool folder's own install: `npx --prefix ./tools eslint@9.1.0 .`
3. Publish: `npx wrangler@3.80.0 deploy`
