---
"universal-plugin": patch
---

`schema/extension.schema.json` now describes every `scripts` entry `plugin build` reads: the `forward` form of a CLI forwarder (`{ forward }` for the plugin's own CLI, `{ forward, package, version }` for another package's), and the `alias` and `keepNames` options of a compiled script. An editor validating `plugin.json` against it no longer flags those entries, and its descriptions explain each key.
