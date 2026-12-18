---
title: Shipping scripts with skills
description: Give a skill code it can run on every install route, either bundled into the skill or as a forwarder to a CLI, declared once in plugin.json and kept current by plugin build.
---

A skill often needs to run code: a check, a report, a CLI command. universal-plugin lets you ship
that code inside the skill folder, so the agent runs one `node` command line and it works wherever
the skill was installed. You declare the scripts once in `plugin.json`. `plugin build` writes them,
`plugin build --check` catches the ones that fall behind, and `plugin version` keeps their version in
step with the plugin's.

## Why a skill needs its own copy

A skill does not always travel with its package. pnpm 12.11 links the skills of a project's direct
dependencies into the agent's skill directory one folder at a time, and falls back to a copy
([pnpm docs](https://pnpm.io/agent-skills)). A plugin cache keeps only what the plugin ships. A git
install carries no build output. So a skill line like `node ../../../../bin/cli.mjs` finds nothing,
and Node refuses to run a TypeScript file from `node_modules`.

The fix is a file inside the skill folder that needs nothing outside it.

## Two kinds of script

| You want the skill to | Declare | The build writes |
| --- | --- | --- |
| run a small, standalone piece of code, such as a doctor check | a **bundled script**: the source file | the source and its imports, bundled into one `.mjs` |
| run a CLI, yours or another package's, with any of its commands | a **forwarder**: the CLI's bin name | a thin `<bin>.mjs` that hands every argument to the CLI |

A bundled script carries its code, so it suits code you write for the skill. Keep it under 150 KB;
the build warns past that. A forwarder carries no code, so its size never grows with the CLI, and
every command the CLI has works through the one file.

Both go in the same map, under `extensions["org.cyberuni.universal-plugin"].scripts`. Each key is the
file to write, inside the skill that runs it:

```json
"scripts": {
  "skills/doctor/scripts/doctor.mjs": "src/skills/doctor.ts",
  "skills/tasks/scripts/tasks.mjs": { "forward": "tasks" },
  "skills/pod/scripts/cyberlegion.mjs": { "forward": "cyberlegion", "package": "cyberlegion", "version": "2.2.0" }
}
```

Give each skill its own entry, even when two skills run the same CLI. A skill folder can be linked or
copied on its own, so a skill never calls a file in another skill's folder.

## Bundle a script into the skill

Point the entry at your source file. The skill runs the result:

```sh
node <this skill's folder>/scripts/doctor.mjs
```

The source, its tests and its stories stay in your package; only the built file goes in the skill.
Its dependencies are inlined, and Node built-ins stay imports. The object form,
`{ "source": "src/skills/task-get.ts", "command": "task get" }`, also records which CLI command the
script stands in for, so one script can point the agent at another.
[Compiling skill scripts](../../cli/build/#compiling-skill-scripts) covers the bundling rules, the
bundle options, and the data each script embeds.

## Run a CLI from the skill

A forwarder is the route when the skill runs a CLI. The skill calls the forwarder with the command
and arguments it would have given the CLI:

```sh
node <this skill's folder>/scripts/tasks.mjs task get 42
```

The file is named after the CLI's bin, so the entry `{ "forward": "tasks" }` writes `tasks.mjs`.
Each time it runs, the forwarder picks which copy of the CLI to run:

- **In a checkout of the CLI's package**, with its build output present, it runs that checkout's bin.
  Testing the skill exercises your local change, not the last release.
- **Anywhere else**, it runs `npx -y <package>@<version>`.

[Running your CLI from skills](../running-your-cli-from-skills/) explains how it finds the checkout, when it warns that the
build is stale, and why a bare `npx` line in the skill falls short.

### Your own CLI

`{ "forward": "<bin>" }` runs a bin of your plugin's own package, the `package.json` at
`packagePath`. You write no package and no version. The build takes the package name from
`package.json` and the version from `plugin.json`, and `plugin version` restamps it on every release.
The skill always runs the CLI version it was released with.

### Another package's CLI

`{ "forward": "<bin>", "package": "<package>", "version": "<x.y.z>" }` runs a CLI that another
package ships. Read the line from the example above this way:

```json
"skills/pod/scripts/cyberlegion.mjs": { "forward": "cyberlegion", "package": "cyberlegion", "version": "2.2.0" }
```

The `pod` skill runs the `cyberlegion` CLI from the `cyberlegion` package, version 2.2.0. Every user
of the skill runs 2.2.0, whatever cyberlegion they have installed. Only inside a checkout of
cyberlegion itself does the forwarder run that checkout instead.

The version is required because nothing else in your repository records it, and the `npx` fallback
needs an exact one. A range or a tag such as `latest` is refused. Your releases never move it. To
move to a newer cyberlegion, edit `version`, run `plugin build`, and commit the rewritten forwarder.

## Keep the scripts current

Commit the files the build writes, the way you commit the vendor manifests, so a git install
carries them too. Then:

- **Run `plugin build --check` in CI.** It exits 1 when a script is missing, stale or on another
  version, or when the build refused an entry. The build warns on every run while nothing checks a
  plugin's bundled scripts. [Checking the build in CI](../../cli/build/#checking-the-build-in-ci)
  lists the statuses.
- **Run `plugin version` in your release.** It stamps the new version into bundled scripts and own
  forwarders. [Versions](../running-your-cli-from-skills/#versions) shows the wiring for changesets
  and semantic-release.
- **Ask the doctor.** [`doctor-universal-plugin`](../../skills/doctor-universal-plugin/) reports a
  stale script, and a skill line that runs your CLI through `npx` instead of a forwarder.

The *add a CLI forwarder* route of [`init-universal-plugin`](../../skills/init-universal-plugin/)
declares a forwarder, builds it, and rewrites the skill's command lines for you.

Your editor can check each entry as you type. The `scripts` property of
[`schema/extension.schema.json`](https://github.com/cyberuni/universal-plugin/blob/main/packages/universal-plugin/schema/extension.schema.json),
which ships in the `universal-plugin` package, describes every key. The build checks what the schema
cannot, such as whether a bin exists in your `package.json`, and reports a refused entry as a `failed`
row.
