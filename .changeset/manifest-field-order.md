---
"universal-plugin": minor
---

`plugin build` writes each vendor manifest's top-level fields in one fixed, documented order (identity, provenance, components, dependencies, then each vendor's own fields), with any other field last in alphabetical order, so regenerated manifests read the same way and diff cleanly. Nested objects keep the order you wrote. The first build after upgrading rewrites manifests an older version wrote in another order, and `plugin build --check` reports them stale until that rebuild is committed.
