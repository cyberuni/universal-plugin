---
"universal-plugin": patch
---

A pinned `npx` or `upx` call is now read and updated when runner options such as `--prefix=<dir>` or `--prefix <dir>` stand before the package, in skill text and in `mcpServers` args. `plugin version`, `plugin bundle` and `publish check-version` skipped such a pin. An option or its value is no longer taken for the package name, so a `mcpServers` entry that uses `--package`, `-p`, `--call` or `-c` is left unpinned with a warning instead of having that option rewritten.
