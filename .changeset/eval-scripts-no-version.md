---
"universal-plugin": patch
---

`plugin build` no longer embeds the plugin version in a compiled script under `skills/<skill>/evals/`. Such a script is a test fixture, so a release that changes only the version now leaves it unchanged, and eval runners that hash their files do not rerun those cases. Shipped scripts and `forward` entries keep the version. The first build after upgrading rewrites each eval script once, and `plugin build --check` reports it stale until that rebuild is committed.
