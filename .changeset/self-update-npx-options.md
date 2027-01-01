---
"universal-plugin": patch
---

`self-update` now updates an `npx universal-plugin@<version>` pin when runner options such as `--yes` or `--prefix <dir>` stand before the package. It skipped such a pin.
