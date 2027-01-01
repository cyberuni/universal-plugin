---
"universal-plugin": patch
---

A CLI forwarder now runs a complete local build whose bin has a function or method named `require` or `import`, or calls one on an object such as `o.require(id)`, instead of running the published package through `npx` (#364). Run `plugin build` to rewrite your forwarders.
