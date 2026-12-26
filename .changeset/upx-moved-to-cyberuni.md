---
"universal-plugin": minor
---

The `upx` runner moved from `@repobuddy/upx` to `@cyberuni/upx`. The `upx` bin that this package
installs now runs `@cyberuni/upx` 0.4.0, and `adopt-upx` and the docs name the new package.

- **Installed `@repobuddy/upx` globally?** Run `npm rm -g @repobuddy/upx`, then
  `npm i -g @cyberuni/upx`. Both install a `upx` command, so npm fails with `EEXIST` while the old
  one is there.
- **Installed `universal-plugin` globally?** Updating it is enough; it already provides `upx`.

The newer runner also adds `--root <dir>` to search extra folders, skips an installed copy whose bin
file is missing instead of crashing, runs a bin that lacks its execute bit, and no longer contacts
the registry to find global installs.
