---
"universal-plugin": patch
---

The `adopt-upx` skill now moves the pinned `npx` calls in all of a skill's Markdown files to `upx`, not only those in `SKILL.md`. Mark a call with `<!-- upx: keep -->`, on its line or on a line of its own above it or its fenced block, to keep it on `npx`.
