---
title: init-universal-plugin
description: Create a plugin, adopt an existing one onto the open standard, or change what it declares, including the plugins it depends on.
---

Creates a plugin, adopts an existing one onto the open standard, or changes what an existing one
declares: its vendors, its components, and the plugins it depends on. It is the only skill of the four that writes the canonical `plugin.json`.

It runs five phases: survey, classify, confirm, apply, verify.

## The confirm phase

Adoption turns hand-written vendor manifests into build output, so the skill states the plan and
waits for approval before it rewrites anything you authored. Creating a file that does not exist yet
needs no approval.

## Adoption is lossless by contract

After the build, `git diff` over the vendor manifest paths should show formatting churn and nothing
else. A field that disappeared is a regression.

## Adding, changing, and removing dependencies

Ask the skill to add, change, or remove a plugin your plugin needs, such as "add tracer@acme to my
plugin's dependencies". It edits the list at
`extensions["io.github.cyber-uni.plugin-manager"].dependencies` in the root `plugin.json`, then
rebuilds. [Plugin dependencies](../../cli/build/#plugin-dependencies) describes the entry forms and
what the build does with them.

- **Add.** It writes `"<name>"` for a plugin in your plugin's own marketplace and
  `"<name>@<marketplace>"` for one in another. When you name a version range or a commit, it writes
  the object form, `{ "name", "marketplace", "version" }` or `sha` in place of `version`. It never
  puts a range in the string, because Claude Code drops it.
- **Change.** It edits the entry in place. Adding a range or a pin turns a string into an object;
  removing both turns it back into a string.
- **Remove.** It deletes the entry, then the `dependencies` key once the list is empty, then the
  `io.github.cyber-uni.plugin-manager` object once it holds nothing else.
- **Move an older list.** A plugin from an earlier release keeps its list under
  `extensions["org.cyberuni.universal-plugin"].dependencies`. When you edit the list, the skill moves
  every entry to the new key, deletes the old list, and tells you it did.

After the rebuild it reads `dependencies` in `.claude-plugin/plugin.json` to confirm each entry. It
relays a build warning about a dependency your catalog cannot resolve and leaves the fix to you. A
dependency in another marketplace installs only when your catalog allows that marketplace; the
[`marketplace`](../marketplace/) skill sets that.

The skill edits the declaration only. To check whether the declared dependencies are installed, use
the `dependency` skill of cyber-agentkit (`dependency doctor`).

## Releasing a non-npm plugin with changesets

A plugin installed from git or a marketplace catalog often has no `package.json`, and changesets
cannot release anything without one. When the repository carries `.changeset/` and the plugin root
has no `package.json`, `plugin init` writes a minimal private one:

```json
{ "name": "my-plugin", "private": true, "version": "1.0.0" }
```

The version comes from the `plugin.json` being replaced, else `0.0.0`. Init also adds two scripts
to the repository root `package.json`:

- `"version": "changeset version && universal-plugin plugin version --from-package --root <plugin-root>"`
  carries each release number into `plugin.json`, the vendor manifests, and the catalogs.
- `"release": "changeset publish"` tags the release. `changesets/action` turns that tag into a
  GitHub release when its step sets `publish-script`.

Set `"privatePackages": { "version": true, "tag": true }` in `.changeset/config.json`, or
`changeset publish` makes no tag. The skill offers this setup in its confirm phase. If you decline,
it passes `--no-changesets`.

Init also offers three scripts in the repository root `package.json`, with or without changesets:
`build` runs `plugin build`, `check` runs `plugin build --check`, and `check-version` runs
`publish check-version`, so `pnpm run check` fails on a stale build. A script you already have under
one of those names is never changed; init prints the line to add. Declining passes `--no-scripts`.

When the repository has no release tool yet, the skill asks how you will release the plugin. If you
choose changesets, it sets up `.changeset/` first, so init then writes the `package.json`. Other
release tools don't need one.

## Releasing with semantic-release

When the repository uses semantic-release, or you choose it, the skill edits its config. It shows
the `plugins` list before and after, and it writes nothing until you approve. `plugin init` itself
never touches release config.

- `@semantic-release/exec` runs
  `prepareCmd: "universal-plugin plugin version ${nextRelease.version}"`, which stamps the release
  number into `plugin.json`, the vendor manifests, the catalogs, the skill pins, and the version
  each [CLI forwarder](../../cli/build/#running-the-plugins-own-cli-from-a-skill) embeds.
- `@semantic-release/git` commits those files back. Copilot CLI and GitHub-hosted marketplaces read
  `plugin.json` from the repository, so they only see a release that was committed.
- For a plugin that ships to no npm package, `@semantic-release/npm` is dropped. Setting
  `npmPublish: false` is not enough, because that plugin still edits `package.json`.

A plugin with no `package.json` ends up with a config like this:

```json
{
  "branches": ["main"],
  "plugins": [
    "@semantic-release/commit-analyzer",
    "@semantic-release/release-notes-generator",
    ["@semantic-release/exec", {
      "prepareCmd": "npx universal-plugin@<version> plugin version ${nextRelease.version}"
    }],
    ["@semantic-release/git", {
      "assets": [
        "plugin.json", ".claude-plugin/**", ".cursor-plugin/**", ".codex-plugin/**",
        ".agents/plugins/marketplace.json", ".github/plugin/**", "com.github.copilot/**",
        "skills/**", ".plugin/pins.json"
      ]
    }],
    "@semantic-release/github"
  ]
}
```

Install `@semantic-release/exec` and `@semantic-release/git` wherever the release job runs.

## Releasing with release-it

When the repository uses release-it, or you choose it, the skill adds an `after:bump` hook that runs
the stamp. release-it runs that hook before its release commit and tag, so the stamped files ship in
the tagged commit. The skill keeps any hook you already have and runs the stamp after it.

A plugin with no `package.json` also gets `"npm": false`:

```json
{
  "npm": false,
  "hooks": {
    "after:bump": "npx universal-plugin@<version> plugin version ${version}"
  }
}
```

With `"npm": false`, release-it reads the current version from the latest git tag, not from
`plugin.json`. With no tag, the first release starts from `0.0.0` and the stamp refuses it. So when
the repository has no tag, the skill offers to tag the current commit with the version `plugin.json`
holds, such as `git tag v1.2.0`. It creates the tag only once you approve. Push the tag yourself
before a release runs in CI.

An npm-shipped plugin keeps release-it's npm plugin, which bumps `package.json`, and needs no tag.

## Releasing with release-please

When the repository uses release-please, or you choose it, the skill writes its two files once you
approve. For a plugin with no `package.json`:

- `release-please-config.json` sets `release-type: simple` and an `extra-files` entry that bumps
  `plugin.json`.
- `.release-please-manifest.json` holds the version `plugin.json` holds now, such as
  `{ ".": "1.2.0" }`, so the first release PR starts from it.

An npm-shipped plugin uses `release-type: node` instead, which bumps `package.json`.

release-please runs no command before its release commit, so a workflow step on the release PR
restamps the plugin. The skill shows that step, and you add it to your workflow. The step pushes
with a GitHub App token, because a push made with the default `GITHUB_TOKEN` starts no workflow run
and the release PR's checks would never run. The [`version`](../version/) skill has the full
workflow and the App setup.

## See also

- [`doctor-universal-plugin`](../doctor-universal-plugin/) — diagnoses a plugin without writing anything
- [`plugin build`](../../cli/build/) — the CLI command that runs under the hood, for scripting and CI
