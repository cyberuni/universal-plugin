---
"universal-plugin": patch
---

The `adopt-upx` skill no longer passes over a skill in a folder named `build` or `dist`. In a git repository, it now scans tracked files and new files that are not ignored, so it also leaves ignored output such as `out/` unchanged. An ignored folder passed as an argument is reported and not scanned. Outside a git repository it still skips build output by folder name, and now names each skipped folder that holds a `SKILL.md`.
