---
title: scripts
description: "Reference for the scripts map in plugin.json: the .mjs files plugin build writes into skill folders, as compiled scripts or CLI forwarders."
---

`scripts` lists the `.mjs` files `plugin build` writes into your skill folders. It lives in the
canonical `plugin.json`, under `extensions["org.cyberuni.universal-plugin"]`:

```json
{
  "extensions": {
    "org.cyberuni.universal-plugin": {
      "scripts": {
        "skills/doctor/scripts/doctor.mjs": "src/skills/doctor.ts",
        "skills/tasks/scripts/task-get.mjs": { "source": "src/skills/task-get.ts", "command": "task get" },
        "skills/tasks/scripts/tasks.mjs": { "forward": "tasks" },
        "skills/pod/scripts/cyberlegion.mjs": { "forward": "cyberlegion", "package": "cyberlegion", "version": "2.2.0" }
      }
    }
  }
}
```

The map is build input. It never reaches a vendor manifest, and `--vendor` does not narrow it. Its
JSON Schema is the `scripts` property of `schema/extension.schema.json`, which ships in the
`universal-plugin` package.

## Keys

Each key is the path of the file the build writes, relative to the plugin root.

- It must end in `.mjs`.
- It must stay inside the plugin root. An absolute path, or one that climbs out with `..`, is refused.
- It belongs inside the skill that runs it, such as `skills/<skill>/scripts/<name>.mjs`. pnpm and
  plugin caches can link or copy a skill folder on its own, so a skill never calls a file in another
  skill's folder. Two skills that run the same CLI each get their own entry.

## Values

A value takes one of three forms. The keys an object holds decide which.

| Form | Value | The build |
| --- | --- | --- |
| Compiled script | `"<source>"` | bundles the source into one self-contained `.mjs` |
| Compiled script with options | `{ "source", "command"?, "alias"?, "keepNames"? }` | the same, with the options set |
| CLI forwarder | `{ "forward" }` or `{ "forward", "package", "version" }` | writes a thin script that runs the CLI |

An object with a `forward` key is a forwarder. Any other object is a compiled script.

### Compiled script

The build compiles the source into one file that imports only Node built-ins. Use it for a script
that stands alone, such as a doctor check. [Compiling skill
scripts](../../cli/build/#compiling-skill-scripts) describes how the build bundles it and what its
header holds.

| Key | Type | Required | Meaning |
| --- | --- | --- | --- |
| `source` | string | yes | The source file, relative to the plugin root. The string form is this path alone. |
| `command` | string | no | The CLI command path the entry runs, such as `task get`. Every compiled script embeds the map of command paths to entries. The build warns when two entries declare the same command. |
| `alias` | object | no | Maps an import specifier to the package specifier or plugin-root-relative path to bundle in its place. Each key and value is a non-empty string. |
| `keepNames` | boolean | no | Keeps the names of functions and classes, for code that reads them at run time. |

The schema flags any other key. The build ignores it.

### CLI forwarder

A forwarder is a thin script that runs a CLI. It holds none of the CLI's code. It passes every
argument through, inherits stdio, and exits with the CLI's exit code. A skill runs it with `node`:

```sh
node <this skill's folder>/scripts/<bin>.mjs <args>
```

The build writes it from a template; it compiles nothing. Use it when a skill runs a CLI, so every
command the CLI has works through one file. [Running your CLI from
skills](../../concepts/running-your-cli-from-skills/) explains why skills use it and how it picks
the CLI at run time.

| Key | Type | Required | Meaning |
| --- | --- | --- | --- |
| `forward` | string | yes | The bin name of the CLI. The file must be named `<forward>.mjs`. |
| `package` | string | for another package's CLI | The npm package that ships the bin. Naming the plugin's own package is the same as leaving it out. |
| `version` | string | with `package` | The exact version of `package` the forwarder runs outside a checkout. A range or a tag such as `latest` is refused. |

A forwarder takes no other key. `source`, `command`, `alias` and `keepNames` are refused.

`forward` has two forms.

**The own form**, `{ "forward": "<bin>" }`, runs your plugin's own CLI. `<bin>` must be a bin of the
`package.json` at `packagePath`. The forwarder takes that package's name and the version in
`plugin.json`. `plugin version` restamps that version on every release, with every other place the
version lives, and `publish check-version` compares it. A `version` here is refused, because
`plugin.json` already carries it.

**The pinned form**, `{ "forward": "<bin>", "package": "<pkg>", "version": "<x.y.z>" }`, runs
another package's CLI. Nothing in your repository records that package's version, so the entry
carries it. `plugin version` leaves it alone and `publish check-version` does not compare it. To move
it, edit `version` in the entry, run `plugin build`, and commit the rewritten file.

The version is what the forwarder runs outside a checkout of that package: `npx -y <pkg>@<version>`.
It never runs a copy of the CLI on `PATH` or in your `node_modules`. So
`{ "forward": "cyberlegion", "package": "cyberlegion", "version": "2.2.0" }` runs cyberlegion 2.2.0
for every user of the skill, whatever cyberlegion they have installed. Only inside a checkout of
cyberlegion itself does it run that checkout's bin.

## Refused entries

The build refuses an entry it cannot write and writes nothing for it:

- a key that does not end in `.mjs`, or leaves the plugin root;
- a compiled script with no `source`, or a `command`, `alias` or `keepNames` of the wrong type;
- a forwarder whose `forward` is not a bin name, or whose file is not named `<forward>.mjs`;
- a forwarder with a key it does not take;
- the own form when the plugin ships to no package, when `<bin>` is not a bin of that package, when
  it sets `version`, or when `plugin.json` has no `version`;
- another package's forwarder with no `version`, or a `version` that is not exact.

Each refused entry reports a `failed` row under its declared path with the reason, and `plugin build`
and `plugin build --check` both exit 1. The other entries still build. The schema catches most of
these in your editor. It cannot see `package.json`, and it cannot compare a key with its value, so the
build alone checks the bin and the file name.

## Keeping the files current

Commit every file the map writes, and run `plugin build --check` in CI. [Checking the build in
CI](../../cli/build/#checking-the-build-in-ci) lists the statuses it reports. Run `plugin version` in
your release flow so the own form and compiled scripts carry the new version; [Running your CLI from
skills](../../concepts/running-your-cli-from-skills/#versions) shows the wiring for changesets and
semantic-release.
