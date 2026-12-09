---
title: Development to release
description: The cycle a plugin goes through with universal-plugin, from creating it to installing a release, and which command or skill handles each step.
---

This guide follows a plugin from creation to release. Each step names the command or skill that
does it and links to the page with the details. The cycle has five stages:

1. Create the plugin once.
2. Develop: edit, build, install locally, and try it in each runtime.
3. Check in CI that the derived files and versions are current.
4. Release: pick the number and stamp it everywhere.
5. Distribute: make the release installable.

## 1. Create

Ask the [`init-universal-plugin`](../../skills/init-universal-plugin/) skill to set up the plugin. It
writes the canonical `plugin.json`, or adopts an existing Claude Code, Cursor, or Codex plugin onto
it, and asks which runtimes to target. Under the skill, [`plugin init`](../../cli/overview/#commands)
does the writing. It also registers the plugin in the repository's
[local marketplace](../../cli/marketplace/#plugin-init-registers-one-plugin) and adds three scripts to
the root `package.json`:

| Script | Runs |
|---|---|
| `build` | `plugin build` |
| `check` | `plugin build --check` |
| `check-version` | `publish check-version` |

Decide now how the plugin will be released. The skill asks, and wires the release tool you pick in
step 4. A new plugin gets its first number from `plugin.json`; set it once with
`plugin version 0.1.0` if it has none.

## 2. Develop

`plugin.json` is the only manifest you edit. Every vendor manifest is build output.

1. **Edit** `plugin.json` and the components it points at: skills, agents, hooks, MCP servers. To add
   a vendor, a component, or a dependency on another plugin, ask `init-universal-plugin` again.
2. **Build.** Run [`plugin build`](../../cli/build/), or ask the
   [`build-plugin`](../../skills/build-plugin/) skill. It writes each vendor's manifest, refreshes the
   catalogs the repository carries, and compiles any skill scripts and CLI forwarders.
3. **Install locally.** Run [`plugin install`](../../cli/install/) once. It links the plugin into
   Claude Code's and Cursor's local plugin folders, so later edits reach them after a rebuild and a
   reload. Codex and Copilot CLI install from the repository's
   [local marketplace](../../cli/marketplace/) instead.
4. **Try it** in each runtime. A skill that runs the plugin's own CLI does so through a
   [forwarder](../../concepts/running-your-cli-from-skills/), which runs your checkout, so you test
   your change and not the last release.
5. **Diagnose** with the [`doctor-universal-plugin`](../../skills/doctor-universal-plugin/) skill when
   something does not load, or before a release. It reports what is declared, unbuilt, stale, or
   drifting, and changes nothing.

Commit the derived files with the change that caused them.

## 3. Check in CI

Run these on every pull request. All of them are read-only.

| Command | Fails when |
|---|---|
| [`plugin build --check`](../../cli/build/#checking-the-build-in-ci) | A derived manifest, catalog, compiled script, or forwarder is missing or stale |
| [`publish check-version`](../../cli/version/#check-the-version-in-ci) | The files that carry the version disagree |
| `plugin validate` | `plugin.json` breaks the Agent Plugins schema or a declared vendor's rules |
| [`marketplace validate`](../../cli/marketplace/#marketplace-validate-checks-what-the-repository-carries) | A catalog breaks the schema its runtime loads, or a dependency cannot resolve |

The fix for the first two is the same: rebuild or restamp locally, and commit the result.

## 4. Release

One number lives in many files: `plugin.json`, the vendor manifests, the catalogs, the skills' pinned
`npx` calls, the forwarders, and marked MCP servers. [`plugin version`](../../cli/version/) writes it
into all of them in one call and rebuilds. Never edit a version by hand.

Who picks the number depends on the release tool. Wire the stamp into it once, and every release
runs it:

| Release tool | The stamp runs |
|---|---|
| None | `plugin version patch`, `minor`, or `major`, which you run, or the [`version`](../../skills/version/) skill |
| changesets | `changeset version && universal-plugin plugin version --from-package`, as the `version` script |
| semantic-release | `plugin version ${nextRelease.version}` from `@semantic-release/exec` |
| release-it | `plugin version ${version}` from the `after:bump` hook |
| release-please | `plugin version --from-package`, or `--from-manifest` for a plugin with no `package.json`, in a step on the release PR |

[Wire it into the release tool](../../cli/version/#wire-it-into-the-release-tool) has each tool's
full configuration. The [`init-universal-plugin`](../../skills/init-universal-plugin/) skill writes it
for you.

Whichever tool you use, the stamped files must be committed in the release commit. Copilot CLI and
marketplaces on GitHub read `plugin.json` from the repository, so a number that only reached the npm
package never reaches them. Tag the release commit; a marketplace entry pins its tag or commit.

## 5. Distribute

A release reaches users through one or more of these:

- **The repository's own catalog.** Users add the repository as a marketplace and install from it.
  `plugin build` keeps this plugin's entry at the new version. The
  [`marketplace`](../../skills/marketplace/) skill sets the catalogs up and writes the README's
  install section.
- **A shared marketplace.** The [`publish-plugin`](../../skills/publish-plugin/) skill opens a pull
  request that lists the plugin in another marketplace repository, or moves its listing to the new
  release. It checks that the release's tag exists first.
- **npm.** A plugin that ships in an npm package is published by the release tool. A marketplace
  entry can point at the package.

Then start the cycle again at step 2.

## Keep the toolchain current

Skills and scripts call `universal-plugin` at a pinned version. The
[`upgrade-plugin`](../../skills/upgrade-plugin/) skill moves those pins to a newer release. That is
the version of the tool you call, not the version of your plugin.
