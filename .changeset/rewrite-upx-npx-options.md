---
"universal-plugin": patch
---

The `adopt-upx` skill no longer passes over an `npx` call with an option `upx` does not have, such as `--prefix`, without saying so. The call stays unchanged and the output names the file, line and option.
