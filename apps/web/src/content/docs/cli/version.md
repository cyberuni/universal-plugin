---
title: plugin version
description: Stamp the plugin's version into every file that carries one, then rebuild the vendor manifests.
---

`plugin version` sets the number a plugin releases under. One call writes it into every file that
carries the version, then runs [`plugin build`](../build/) so the vendor manifests and catalogs
follow. `plugin build` never decides a version; this is the only command that writes one
([ADR-0010](https://github.com/cyberuni/universal-plugin/blob/main/packages/universal-plugin/.agents/spec/design/decisions/0010-version-policy.md)).

The [`version`](../../skills/version/) skill runs this command for you and asks which release type
to use. The [Development to release](../../guides/development-to-release/) guide shows where it fits
in a release.

## Usage

```
universal-plugin plugin version [options] [bump]
```

```bash
universal-plugin plugin version minor            # plain repository: the author picks
universal-plugin plugin version 1.4.0            # semantic-release, release-it
universal-plugin plugin version --from-package   # changesets, release-please with an npm package
universal-plugin plugin version --from-manifest  # release-please with no package.json
universal-plugin plugin version patch --dry-run  # show the files it would write
```

## Where the number comes from

Give exactly one source:

| Source | Call | Used by |
|---|---|---|
| A release type | `plugin version minor` | Plain repositories, with no `packagePath` |
| An explicit number | `plugin version 1.4.0` | semantic-release, release-it |
| The package's `package.json` | `plugin version --from-package` | changesets, release-please with an npm package |
| The canonical `plugin.json` | `plugin version --from-manifest` | release-please with no `package.json` |

A release type is one of `major`, `minor`, `patch`, `premajor`, `preminor`, `prepatch`, or
`prerelease`, applied to the version `plugin.json` holds. `--preid beta` names the prerelease, so
`plugin version preminor --preid beta` on `1.2.0` gives `1.3.0-beta.0`. A new plugin has no version
to bump from, so set the first one explicitly, such as `plugin version 0.1.0`.

With `packagePath` declared in `.agents/universal-plugin.json`, the package owns the number. A release
type is refused there: bump the package with your release tool, then run `--from-package`. An explicit
number and `--from-package` stay allowed. `--from-package` reads `<packagePath>/package.json`, or the
plugin root's `package.json` when no `packagePath` is declared. `--from-manifest` restamps every other
place at the number `plugin.json` already holds, with no advance check, and is refused where
`packagePath` is declared.

## What it writes

- `plugin.json`, and the `packagePath` `package.json` for a release type or an explicit number.
- Every `npx`/`upx <pkg>@<version>` pin in the text files under the skills directory (Markdown,
  json/yaml, and `.js`, `.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`, `.sh`, `.py` scripts). The plugin's own
  package moves to the new version, other pnpm-workspace CLIs to their workspace versions, and external
  packages are left alone. A skill with `metadata.pin-exempt: true` is skipped.
- `.plugin/pins.json`.
- The version each [compiled skill script](../build/#compiling-skill-scripts) embeds in its header, and
  each [CLI forwarder](../build/#running-the-plugins-own-cli-from-a-skill) to the plugin's own package.
  A forwarder that pins another package keeps its pin.
- Each authored `mcpServers` entry marked `pinToPluginVersion`, inline or in the mcp file, keeping the
  marker.
- Then, unless `--no-build`, everything `plugin build` derives: the vendor manifests and the
  marketplace catalogs.

## Options

| Flag | Description |
|---|---|
| `--from-package` | Take the version the package's `package.json` already holds |
| `--from-manifest` | Restamp at the version `plugin.json` already holds |
| `--preid <id>` | Prerelease identifier for the `pre*` release types |
| `--force` | Allow a version that does not advance on the current one |
| `--no-build` | Skip re-deriving the vendor manifests; run `plugin build` yourself afterward |
| `--dry-run` | Print what would be written without writing |
| `--format <json\|toon>` | Output format (default `toon`) |
| `--root <path>` | Plugin root directory |

## Output

The result names the old and new versions and one row per file, with what happened to it:

| Action | Meaning |
|---|---|
| `updated` | The file's `version` field was set |
| `stamped` | A pin or embedded version inside the file was rewritten |
| `derived` | `plugin build` rewrote the file afterward |
| `planned` | `--dry-run`: the file would be written |

A plugin with no package and no pins, released from `1.2.0`:

```
from: 1.2.0
to: 1.3.0
files[2]{path,action}:
  plugin.json,updated
  .claude-plugin/plugin.json,derived
summary: "updated 1, stamped 0, derived 1"
```

The next step goes to stderr: review and commit the stamped files, or run `plugin build` after
`--no-build`. `--format json` adds the list of pins it moved.

## What it refuses

Each refusal writes nothing and exits 1:

- A number that does not advance on the current one. Pass `--force` to set it anyway.
- A release type when `plugin.json` holds no version yet. Pass an explicit number.
- A release type when `packagePath` is declared. Bump the package, then run `--from-package`.
- More than one source, such as a number with `--from-package`, or `--from-package` with
  `--from-manifest`.
- `--from-package` with no `package.json` to read, or one that holds no version or the placeholder
  `0.0.0-development`. In a changesets repository the message shows the private `package.json` a
  plugin that ships to no npm package needs.
- `--from-manifest` when `plugin.json` holds no version or `0.0.0-development`.
- A version that is not valid semver.

## Wire it into the release tool

Run the stamp once per release, from the release tool:

| Tool | Wiring |
|---|---|
| changesets | `changeset version && universal-plugin plugin version --from-package --root <plugin>` as the root `version` script. `plugin init` writes it |
| release-please, npm package | `universal-plugin plugin version --from-package` after the release PR bumps the package |
| release-please, no `package.json` | a workflow step on the release PR runs `universal-plugin plugin version --from-manifest`, [below](#release-please-with-no-packagejson) |
| semantic-release | `@semantic-release/exec` with `prepareCmd: "universal-plugin plugin version ${nextRelease.version}"` |
| release-it | `"hooks": { "after:bump": "universal-plugin plugin version ${version}" }`, with `"npm": false` for a plugin that ships to no npm package |

The [`init-universal-plugin`](../../skills/init-universal-plugin/#releasing-with-semantic-release)
skill writes this wiring for each tool.

### semantic-release

semantic-release stamps files that exist only in the npm package unless `@semantic-release/git`
commits them back, with `assets` of `plugin.json`, the vendor manifests, `skills/**`,
`.plugin/pins.json`, and the mcp file. Git-sourced installs (Copilot CLI, GitHub-hosted marketplaces)
read `plugin.json` from the repository, so the commit-back is required for those channels. Without it
they are unsupported. `doctor` reports `semantic-release-no-stamp` when no `prepareCmd` runs
`plugin version`, and `semantic-release-npm-unshipped` when a plugin that ships to no npm package
still runs `@semantic-release/npm`. It reports `semantic-release-no-commit` when the stamp runs but
no `@semantic-release/git` commits it, and `semantic-release-git-before-exec` when git is listed
before exec, since plugins prepare in list order.

### release-it

release-it with `"npm": false` ignores `package.json` and reads the current version from the latest
git tag, so a plugin with no package can release with it. The `after:bump` hook runs before the
release commit and tag, and the commit includes every tracked file the hook changed:

```json
{
  "npm": false,
  "hooks": { "after:bump": "universal-plugin plugin version ${version}" }
}
```

Before the first release, tag the commit that carries the current version (`git tag v1.2.0`).
release-it reads the tag, not `plugin.json`: without one it starts from `0.0.0`, and
`plugin version` refuses a number that does not advance.

### release-please with no `package.json`

release-please releases a plugin with no `package.json`. `release-type: simple` keeps the number in
`.release-please-manifest.json` (`{ ".": "1.2.3" }`) and updates only `CHANGELOG.md` and a
`version.txt` it skips when absent. `extra-files` bumps `plugin.json`:

```json
{
  "packages": {
    ".": {
      "release-type": "simple",
      "extra-files": [{ "type": "json", "path": "plugin.json", "jsonpath": "$.version" }]
    }
  }
}
```

release-please runs no command before its release commit, so the vendor manifests, catalogs, skill
pins and compiled scripts stay on the old number. Restamp the release PR in the same workflow, right
after the action. `--from-manifest` takes the number `plugin.json` already holds.

Both pushes need a token that starts workflow runs. A push made with the default `GITHUB_TOKEN`
starts none, so the release PR's checks would never run on its head commit, and a required check
would block the merge. Mint a GitHub App token for the run and give it to release-please and to
`actions/checkout`, which pushes the restamp with it:

```yaml
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  release-please:
    runs-on: ubuntu-latest
    steps:
      - id: app-token
        uses: actions/create-github-app-token@v3
        with:
          client-id: ${{ vars.RELEASE_APP_CLIENT_ID }}
          private-key: ${{ secrets.RELEASE_APP_PRIVATE_KEY }}
      - id: release
        uses: googleapis/release-please-action@v5
        with:
          token: ${{ steps.app-token.outputs.token }}
      - if: ${{ steps.release.outputs.prs_created == 'true' }}
        uses: actions/checkout@v7
        with:
          ref: ${{ fromJSON(steps.release.outputs.pr).headBranchName }}
          token: ${{ steps.app-token.outputs.token }}
      - if: ${{ steps.release.outputs.prs_created == 'true' }}
        run: |
          npx -y universal-plugin@latest plugin version --from-manifest
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add -A
          git diff --cached --quiet || { git commit -m "chore: restamp the plugin version"; git push; }
```

Set the App up once:

1. Create a GitHub App with the repository permissions Contents, Pull requests and Issues set to
   read and write. release-please labels its PR through the Issues API.
2. Install it on the repository.
3. Store its client ID as the variable `RELEASE_APP_CLIENT_ID` and a private key as the secret
   `RELEASE_APP_PRIVATE_KEY`.

The workflow's own `GITHUB_TOKEN` then needs only `contents: read`, because every write goes through
the App token.

- release-please force-pushes its branch each time it updates the PR, which drops the restamp commit.
  The action reports an updated PR in `prs_created` as well, so the step runs again and restamps it.
- The App token is minted for this run, expires within an hour, and is revoked when the job ends.
  The private key is the one standing secret, and it reaches only the repositories the App is
  installed on. A personal access token works too, but it is long-lived and acts as a person.
- `release-please-action@v5` and `actions/checkout@v7` run on Node 24. A self-hosted runner needs
  Actions Runner v2.327.1 or later.
- Do not re-run CI with `workflow_dispatch` (`gh workflow run`) instead. Checks from a
  `workflow_dispatch` run do not count toward a required check.
- Do not list the stamped files in `extra-files` instead. The skill pins and the compiled script
  headers are not a `$.version` field, and the vendor manifests and catalogs belong to `plugin build`.
- With `packagePath` declared, bump the package and run `--from-package` instead. `--from-manifest` is
  refused there.

`doctor` reports `release-please-no-restamp` when `extra-files` bumps `plugin.json` and no workflow runs
`plugin version`, and `release-please-restamp-no-ci` when the restamp is pushed with the default
`GITHUB_TOKEN`.


## Check the version in CI

`publish check-version` is read-only. It fails when `package.json`, `plugin.json`, the vendor
manifests, the catalogs, the skill pins, or a marked `mcpServers` entry carry different versions:

```bash
universal-plugin publish check-version --root plugins/my-plugin
```

It and `doctor` report a place that still holds `0.0.0-development` as `unstamped` (severity low),
apart from `version-drift`. The repair for a package-sourced drift is
`universal-plugin plugin version --from-package`.
