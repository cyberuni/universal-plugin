---
"universal-plugin": minor
---

`plugin build` warns when a plugin declares compiled skill scripts while no `package.json` script or CI workflow runs `plugin build --check` for it, naming the package and the `check` script to add.
