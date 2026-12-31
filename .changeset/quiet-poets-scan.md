---
"universal-plugin": patch
---

A CLI forwarder now reads imports and requires from code only. A complete local build whose bin has `import` or `require` in a comment or a string is run, not replaced by the published package through `npx` (#357). A path that starts with a string and adds to it, such as `import('./' + name)`, now counts as computed and runs `npx`. Run `plugin build` to rewrite your forwarders.
