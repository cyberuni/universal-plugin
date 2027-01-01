# Release configuration

Copy this into your own project's `.releaserc.json`. Your CI does not have `upx`.

<!-- upx: keep -->
```json
{
  "prepareCmd": "npx semver@7.6.3 --help"
}
```
