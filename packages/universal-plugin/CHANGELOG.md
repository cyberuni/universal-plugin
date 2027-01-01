# universal-plugin

## 0.28.1

### Patch Changes

- 918bb2f: The `adopt-upx` skill now asks before it installs or removes a global package, and says when the job is done. Its description is shorter and answers to the same requests.
- b0b98ec: The doctor's `own-package-runner` and `runner-beside-forwarder` checks now report a skill or agent line whose `npx` or `upx` call has an option with a value before the package, such as `--prefix=<dir>` or `--prefix <dir>`.
- 84433be: A CLI forwarder now runs a complete local build whose bin has a function or method named `require` or `import`, or calls one on an object such as `o.require(id)`, instead of running the published package through `npx` (#364). Run `plugin build` to rewrite your forwarders.
- 17feaaa: A pinned `npx` or `upx` call is now read and updated when runner options such as `--prefix=<dir>` or `--prefix <dir>` stand before the package, in skill text and in `mcpServers` args. `plugin version`, `plugin bundle` and `publish check-version` skipped such a pin. An option or its value is no longer taken for the package name, so a `mcpServers` entry that uses `--package`, `-p`, `--call` or `-c` is left unpinned with a warning instead of having that option rewritten.
- 53282d8: A CLI forwarder now reads imports and requires from code only. A complete local build whose bin has `import` or `require` in a comment or a string is run, not replaced by the published package through `npx` (#357). A path that starts with a string and adds to it, such as `import('./' + name)`, now counts as computed and runs `npx`. Run `plugin build` to rewrite your forwarders.
- 1719ba7: The `adopt-upx` skill no longer passes over a skill in a folder named `build` or `dist`. In a git repository, it now scans tracked files and new files that are not ignored, so it also leaves ignored output such as `out/` unchanged. An ignored folder passed as an argument is reported and not scanned. Outside a git repository it still skips build output by folder name, and now names each skipped folder that holds a `SKILL.md`.
- b0b98ec: The `adopt-upx` skill no longer passes over an `npx` call with an option `upx` does not have, such as `--prefix`, without saying so. The call stays unchanged and the output names the file, line and option.
- 1c6632d: The `adopt-upx` skill now moves the pinned `npx` calls in all of a skill's Markdown files to `upx`, not only those in `SKILL.md`. Mark a call with `<!-- upx: keep -->`, on its line or on a line of its own above it or its fenced block, to keep it on `npx`.
- b0b98ec: `self-update` now updates an `npx universal-plugin@<version>` pin when runner options such as `--yes` or `--prefix <dir>` stand before the package. It skipped such a pin.

## 0.28.0

### Minor Changes

- b4bd05b: The `upx` runner moved from `@repobuddy/upx` to `@cyberuni/upx`. The `upx` bin that this package
  installs now runs `@cyberuni/upx` 0.4.0, and `adopt-upx` and the docs name the new package.
  
  - **Installed `@repobuddy/upx` globally?** Run `npm rm -g @repobuddy/upx`, then
    `npm i -g @cyberuni/upx`. Both install a `upx` command, so npm fails with `EEXIST` while the old
    one is there.
  - **Installed `universal-plugin` globally?** Updating it is enough; it already provides `upx`.
  
  The newer runner also adds `--root <dir>` to search extra folders, skips an installed copy whose bin
  file is missing instead of crashing, runs a bin that lacks its execute bit, and no longer contacts
  the registry to find global installs.

## 0.27.0

### Minor Changes

- 26a5cab: The `publish-plugin` skill now offers the public marketplaces that take outside plugins: Anthropic's
  directory, OpenAI's plugin directory, Cursor Marketplace, the community directory for Cursor, and
  Awesome Copilot. It offers the ones that match the plugin's harnesses, prepares the answers for each
  form you pick, and on a new version says which listings need an update.

## 0.26.0

### Minor Changes

- cb6882e: `plugin build` writes each vendor manifest's top-level fields in one fixed, documented order (identity, provenance, components, dependencies, then each vendor's own fields), with any other field last in alphabetical order, so regenerated manifests read the same way and diff cleanly. Nested objects keep the order you wrote. The first build after upgrading rewrites manifests an older version wrote in another order, and `plugin build --check` reports them stale until that rebuild is committed.

### Patch Changes

- cb51fd8: `plugin build` no longer embeds the plugin version in a compiled script under `skills/<skill>/evals/`. Such a script is a test fixture, so a release that changes only the version now leaves it unchanged, and eval runners that hash their files do not rerun those cases. Shipped scripts and `forward` entries keep the version. The first build after upgrading rewrites each eval script once, and `plugin build --check` reports it stale until that rebuild is committed.
- a33e4f5: `schema/extension.schema.json` now describes every `scripts` entry `plugin build` reads: the `forward` form of a CLI forwarder (`{ forward }` for the plugin's own CLI, `{ forward, package, version }` for another package's), and the `alias` and `keepNames` options of a compiled script. An editor validating `plugin.json` against it no longer flags those entries, and its descriptions explain each key.

## 0.25.0

### Minor Changes

- 24d5a2c: `doctor-universal-plugin` reports `unchecked-scripts` for a plugin whose compiled skill scripts no `package.json` script or CI workflow checks with `plugin build --check`, naming the package and the script line to add.
- 24d5a2c: `plugin build` warns when a plugin declares compiled skill scripts while no `package.json` script or CI workflow runs `plugin build --check` for it, naming the package and the `check` script to add.

## 0.24.2

### Patch Changes

- 7cff50d: The generated CLI forwarder now runs npx with `--prefix` set to its own folder. Before this change, running a forwarder from the root of a pnpm workspace where the package is a dependency of a nested project failed with `<bin>: not found`: npx treated the nested copy as installed but could not find its bin. The CLI still runs in the user's working directory. Run `plugin build` to regenerate your forwarders.

## 0.24.1

### Patch Changes

- a6ec616: The CLI forwarder now warns that the build output is older than `src/` only in a development
  checkout, one with a `.git` entry at or above the package and no `node_modules` on the way. In an
  installed copy, such as a plugin cache, mtimes follow the order the installer copied files, so the
  warning fired on output that matched its source. The warning now also says the CLI ran anyway.

## 0.24.0

### Minor Changes

- 6e7b2e3: `plugin build` reads a plugin's dependencies from `extensions["io.github.cyber-uni.plugin-manager"].dependencies`, the key cyber-agentkit reads (ADR 0024). `extensions["org.cyberuni.universal-plugin"].dependencies` is still read when the new key declares none, so existing plugins build as before. When both declare a list, the new key wins and the build warns that the old list is ignored. `plugin validate` and `marketplace validate` read the same key.
- 59ce7d3: The `init-universal-plugin` skill adds, changes, and removes the plugins a plugin depends on. It writes them in root
  `plugin.json` under `extensions["io.github.cyber-uni.plugin-manager"].dependencies`, moves a list it finds under
  `org.cyberuni.universal-plugin` to that key, and hands checking whether they are installed to cyber-agentkit's
  `dependency doctor`.
- b8d7a9d: Add `marketplace remove <name>` and `marketplace set`.
  
  `marketplace remove` drops an entry from every catalog that lists it and keeps the rest of each
  catalog as it was. It refuses when a listed plugin still depends on the entry; `--force` removes it
  anyway and names what broke.
  
  `marketplace set` edits a catalog's own fields in place: `--allow-dependencies-on` and
  `--disallow-dependencies-on` change `allowCrossMarketplaceDependenciesOn`, and `--description`,
  `--owner`, `--owner-email`, and `--owner-url` change the description and owner. Each runtime's
  catalog gets only the fields it carries.
  
  A dependency check that finds a cross-marketplace dependency the catalog does not allow now names
  the `marketplace set --allow-dependencies-on` command that fixes it. `marketplace init --force`
  warns about each hand-set field and entry it drops.

### Patch Changes

- 58a635d: `build-plugin` skill: add a `## Done when` list, an `argument-hint`, and evals, and shorten its description's opening sentence, so it passes `/skill check`.
- c77b246: fix(build): a `scripts` entry the build refuses while reading it, such as a forwarder not named `<bin>.mjs`, now reports a `failed` row and fails `plugin build` and `plugin build --check`, where it was only warned about and dropped ([#304](https://github.com/cyberuni/universal-plugin/issues/304)).
- afef190: The CLI forwarder now runs `npx` when the bin builds its import path at run time, such as
  ``import(`../${out}/cli.js`)``. That path names no file the forwarder can check, so a git install
  without build output ran the checkout and crashed. Write the bin's import as a literal to run the
  checkout.
- 59ce7d3: The `init-universal-plugin` skill passes the skill check: its description opens with what it does, it lists its
  `## Done when` criteria and ships the evals that test them, and its release-tool wiring now lives only in
  `references/release-tools.md`.
- 58a635d: `version` skill: quote its description so the front matter is valid YAML.

## 0.23.1

### Patch Changes

- 61b502a: fix: the plugin's `cyber-agentkit` dependency is now a bare name instead of being pinned to the `cyber-uni` marketplace, so it resolves against whichever marketplace the plugin is installed from.
- 6e4fa6d: fix(build): the `plugin build` summary's `failed` count now includes failed script and forward entries, so it matches the rows ([#295](https://github.com/cyberuni/universal-plugin/issues/295)).
- 22e2e76: fix(forwarder): a git-sourced install with no build output now falls through to `npx -y <pkg>@<version>` instead of crashing with `ERR_MODULE_NOT_FOUND`. The forwarder runs a checkout only when its bin and every file the bin imports by a literal relative path exist. The stale-output warning now reads the output folder from those imports, such as `esm/`, and stays quiet when it can't tell ([#298](https://github.com/cyberuni/universal-plugin/issues/298)).

## 0.23.0

### Minor Changes

- db6e7cc: `plugin build --check` now also exits 1 when a vendor manifest (`.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json`, `.codex-plugin/plugin.json`, the `com.github.copilot/` tree, a derived hooks or mcp file) is stale or missing, or when a repository catalog the build refreshes would change. Before, it checked only compiled scripts, so a stale manifest passed CI. The error names each file with its status. A repository whose committed manifests are stale will start failing `--check`. To fix it, run `universal-plugin plugin build` and commit the result.
- 791d43a: A skill runs a CLI through one forwarding script per CLI (ADR 0022). Declare `"skills/<skill>/scripts/<bin>.mjs": { "forward": "<bin>" }` under `extensions["org.cyberuni.universal-plugin"].scripts`, and `plugin build` writes a small `.mjs` the skill calls with `node <this skill's folder>/scripts/<bin>.mjs <args>`. In a checkout of the package it runs the checkout's bin with `node`, and warns when `dist/` is older than `src/`. Anywhere else it runs `npx -y <pkg>@<version>`, with the version from `plugin.json`. `plugin build --check` reports a forwarder `missing`, `stale` or `version`, `plugin version` restamps it, and `publish check-version` compares it. A CLI from another package pins its version in the entry (`"package"`, `"version"`), and neither the stamp nor the drift check moves it.
  
  `doctor-universal-plugin`'s `own-package-runner` now reads `pnpm exec <bin>` as well as `npx` and `upx`, and its repair is the `forward` entry to declare. A new `runner-beside-forwarder` finding flags a runner line in a skill that already has a forwarder for that CLI. `init-universal-plugin` gains an "add a CLI forwarder" route. universal-plugin's own skills run its CLI through `scripts/universal-plugin.mjs`, replacing `build.mjs`, `init.mjs`, `version.mjs`, `add.mjs`, `marketplace.mjs`, `update.mjs` and `validate.mjs`.
- 2806445: Remove plugin launchers (ADR 0020, superseded). `plugin build` no longer writes `bin/<name>` from `extensions["org.cyberuni.universal-plugin"].launchers`: only Claude Code puts a plugin's `bin/` on `PATH`, and probes found that Cursor and GitHub Copilot CLI do not. A leftover `launchers` key now warns and is ignored; remove it and any `bin/<name>` it wrote, and have each skill run the CLI through a forwarder (ADR 0022).

### Patch Changes

- f38e952: `doctor-universal-plugin` decides `stale` by content, not by modification time. It used to report every derived manifest as stale after a checkout, because a checkout writes `plugin.json` after derived files it did not change. `plugin build --dry-run` now gives each built vendor a `content` of `unchanged`, `stale` or `missing`, found by comparing the bytes it would write with the bytes on disk. The doctor reads that status, so it agrees with the build and also catches a hand-edit to a derived file.
- 2bde5ee: universal-plugin now depends on `cyber-agentkit` from the `cyber-uni` marketplace (`{ "name": "cyber-agentkit", "marketplace": "cyber-uni" }`), not by bare name. A bare name resolves only in the marketplace the plugin was installed from, so an install from a marketplace that does not list `cyber-agentkit` could not resolve it.
- 9057513: Name the tsconfig file in a failed `extends` message with `/` separators on Windows too.
- 9057513: Find the repository's catalogs and release config on Windows when the plugin root is spelled differently from git's top level, such as the 8.3 short name `os.tmpdir()` returns. `plugin build`, `plugin init`, `plugin version`, `publish check-version` and the doctor skill now spell the repository root the way the plugin root is spelled.

## 0.22.0

### Minor Changes

- 573da91: `plugin init` adds `build`, `check` and `check-version` scripts to the repository root `package.json`, so a CI job can run `pnpm run check` and fail on a stale build or version drift. An existing script is never overwritten; init prints the line to add. `--no-scripts` skips them.

## 0.21.0

### Minor Changes

- 9e739fc: `plugin build` writes a plugin-local launcher, `bin/<name>`, for each entry in the extension's `launchers` map. It is an extensionless, mode 755 `sh` shim that runs an entry inside the package, so a skill can call a bare command instead of `npx` fetching the package at call time. `--check` fails when a launcher is missing, stale or not executable.
- 259691d: `doctor-universal-plugin` reports `own-package-runner`, a low-severity warning, for each skill or agent file that runs `npx` or `upx` on the plugin's own package. It names `file:line` and says to call the launcher `bin/<name>` bare, or to declare one. It claims only the verified case: Claude Code's Bash tool from an npm-sourced install.
- bdaae62: `config get --key packagePath --infer` reports `"."` when no `packagePath` is declared but the plugin root's own `package.json` is public and its `files` publish `plugin.json`, so a skill can tell that a plugin ships through npm without the declaration (#261).
- ad2e429: `marketplace add` now names the metadata an entry still lacks. Each written row lists `missing`: the `description`, `homepage`, `repository`, `license`, and `keywords` that neither this machine nor a flag supplied. stderr names the flags that fill them. A git or npm spec reads nothing locally, so the note shows what to pass, and the command still fetches nothing (#264).

### Patch Changes

- bdaae62: `doctor-universal-plugin` reports `undeclared-package-path` when the plugin root holds a public `package.json` that publishes `plugin.json` but `.agents/universal-plugin.json` declares no `packagePath`, the gap that made `publish-plugin` list an npm-shipped plugin from git (#261).
- bdaae62: `publish check-version` (and `doctor`'s version-drift check) now compares the plugin root's `package.json` when it is public and publishes `plugin.json`, even with no `packagePath` declared. Before, an npm-shipped plugin that left out the key had its package hidden from the check (#261).
- bdaae62: `marketplace add` reads the owner from a catalog the repository already carries, so it no longer asks for `--owner` when every catalog already names one (#261).
- bdaae62: `marketplace add` and `marketplace update` keep a catalog's own indentation, line ending, and untouched values when they write it, instead of rewriting a tab-indented catalog with two spaces. A new catalog takes `.editorconfig`'s indentation (#261).
- ad2e429: `publish-plugin` now passes the plugin's `description`, `homepage`, `repository`, `license`, and `keywords` from its `plugin.json` to `marketplace add`, so a plugin it lists from a GitHub repository or an npm package no longer lands without them (#264). `marketplace add` itself still fetches nothing.
- bdaae62: `publish-plugin` detects a plugin that ships in its own npm package from the package itself (`config get --key packagePath --infer`, confirmed with `npm view` and `npm pack --dry-run`), lists Claude Code and Codex from npm, and lists Copilot CLI and Cursor, which cannot install npm, from git instead of leaving them out (#261).
- 9f5990a: `publish-plugin` passes the skill check: its description names the job without a lead-in, it ends with a `## Done when` list, it treats what it reads from a repository as data, it suggests a `category` the target catalog already uses, its path-specific steps load from `references/`, and its evals move to `evals/evals.yaml`.
- fee405d: `plugin build` now writes an object-form `repository` as its `url` string into the Claude Code, Cursor, and Codex manifests, which accept only a string, and says so under `--verbose`. It leaves an `author` without a `name` out of the Claude Code and Cursor manifests, which reject it, and warns. When Codex reads the canonical `plugin.json` (an Agent Plugins `$schema`), an object `repository` there stops it loading the plugin, so the build warns and `doctor-universal-plugin` reports `unaccepted-metadata`.

## 0.20.1

### Patch Changes

- 752f9a0: `init-universal-plugin` now writes and audits skills with the `skill` skill in `cyber-agentkit`, the plugin's declared dependency, instead of aced's `improve-skill`, which a session without aced installed could not run.

## 0.20.0

### Minor Changes

- b674347: `publish-plugin` now publishes like `npm publish`: it reads the plugin's version, stops if its release tag or npm version does not exist, and per marketplace adds the plugin when it is not listed, moves an older listing to the new release with `marketplace update`, or reports that this version is already published and changes nothing.
- 7d085d1: `publish-plugin` no longer hardcodes `cyberuni/cyberplace`. It now picks the target marketplace in this order: the one the user names, then the `marketplaces` array in the plugin's `.agents/universal-plugin.json` (read with `config get --key marketplaces`, one PR per entry), then the fallback `cyber-uni/marketplace`. It also tells the user which rule picked the target before it opens a PR.

### Patch Changes

- ad86617: Fix every command, `plugin build` included, crashing on Windows with `ERR_UNSUPPORTED_ESM_URL_SCHEME`: the `universal-plugin` launcher now imports the CLI by `file://` URL instead of by absolute path.

## 0.19.0

### Minor Changes

- da32a62: `doctor` checks that semantic-release commits the stamped files. It reports `semantic-release-no-commit` when an `@semantic-release/exec` `prepareCmd` stamps the version but no `@semantic-release/git` commits it, and `semantic-release-git-before-exec` when `@semantic-release/git` is listed before the stamp, since plugins prepare in list order.

### Patch Changes

- 7192658: The `version` skill's release-please workflow now uses `googleapis/release-please-action@v5` and `actions/checkout@v7`. Both run on Node 24; their inputs and outputs (`token`, `prs_created`, `pr`) are unchanged.

## 0.18.0

### Minor Changes

- 760b3d7: `doctor` checks semantic-release wiring. It reports `semantic-release-no-stamp` when the semantic-release config has no `@semantic-release/exec` `prepareCmd` running `plugin version`, and `semantic-release-npm-unshipped` when a plugin that ships to no npm package still runs `@semantic-release/npm`, listed or through the default plugins list.
- c7739a2: The `init-universal-plugin` skill now wires release-it and release-please when the survey finds them or the user picks them, once the user approves. For release-it it adds an `after:bump` hook running `plugin version ${version}`, sets `"npm": false` for a plugin that ships to no npm package, and offers to tag the current commit with the plugin's version when the repository has no tag, since release-it then reads the current version from the tag. For release-please it writes `release-please-config.json` (`release-type: simple` with an `extra-files` entry for `plugin.json`, or `release-type: node` for an npm package) and seeds `.release-please-manifest.json` with the current version, and it hands the user the workflow step that restamps the release PR. `plugin init` gets no new flag.
- 9f5f59a: The `init-universal-plugin` skill now wires semantic-release when the survey finds it or the user picks it. Once the user approves, it adds `@semantic-release/exec` running `plugin version ${nextRelease.version}` in `prepare`, and `@semantic-release/git` to commit the stamped files back. For a plugin that ships to no npm package it drops `@semantic-release/npm`. For release-it and release-please, the skill names the stamp each tool must call. The wiring stays in the skill, and `plugin init` gets no new flag.
- 11c42a6: A plugin that ships to no npm package can now be released with changesets. In a changesets repository with no `package.json` at the plugin root, `plugin init` writes a minimal private one (`name`, `"private": true`, `version`), wires the root `version` script, and adds `"release": "changeset publish"`; `--no-changesets` opts out. `plugin version --from-package` with no package in a changesets repository names that `package.json` and the `privatePackages` setting. `doctor` reports `changesets-no-package`, `changesets-private-untagged`, and `changesets-no-publish-script`.
- fa31d36: release-it is now a documented release model. With `"npm": false` release-it reads the version from the latest git tag and needs no `package.json`; an `after:bump` hook running `universal-plugin plugin version ${version}` stamps it before the release commit and tag. `doctor` reports `release-it-no-stamp` for a release-it config with no hook running `plugin version`.
- bea7278: `doctor` reports `release-please-restamp-no-ci` when a workflow pushes the `--from-manifest` restamp with the default `GITHUB_TOKEN`. That push starts no workflow run, so the release PR's checks never run on its head commit and a required check blocks the merge. The `version` skill's release-please workflow now mints a GitHub App token with `actions/create-github-app-token` and passes it to release-please and to `actions/checkout`.
- 8e20a28: A plugin that ships to no npm package can now be released with release-please. `plugin version --from-manifest` restamps every place at the version `plugin.json` already holds, for a CI step on the release PR after `extra-files` bumps `plugin.json`; it is refused where `packagePath` is declared. `doctor` reports `release-please-no-restamp` when a release-please config bumps `plugin.json` and no workflow runs `plugin version`. The `version` skill gives the config and the workflow.

### Patch Changes

- 7e8b2e1: `doctor` no longer reports `unreleased-content` for a non-npm plugin that a release tool versions. A plugin released with changesets (through a private `package.json`), release-please (its config bumps `plugin.json`), semantic-release, or release-it is skipped like a plugin that declares `packagePath`, because the tool picks the next number at release time.

## 0.17.1

### Patch Changes

- 7c951cc: `plugin bundle` and `publish sync-version` no longer warn that they are removed "in the next minor release", a release that has already shipped. The warning now says they have been deprecated since 0.14.0 and will be removed in a later release.
- 621d36d: The `publish-plugin` skill's clone, fork and pull request commands now use the marketplace repo the user chose instead of always naming `cyberuni/cyberplace`.
- 621d36d: The skill references no longer contradict each other on how the plugin is built and shipped: Copilot CLI reads the canonical `plugin.json` directly, a local install goes through `plugin install` rather than a hand-written symlink, `anthropics/claude-plugins-official` takes no pull requests, the build writes no Cursor command or Codex prompt, `packagePath` lives in `.agents/universal-plugin.json`, and `plugin build` has a `--check` flag.
- 621d36d: The plugin references and the `agentskills-specialist` agent now say Copilot CLI hooks keep the canonical PascalCase event names, which is what the build writes, instead of camelCase.
- 621d36d: The skills now name skills that exist: `buddy-agent-harness:init-buddy-agent-harness`, `buddy-agent-harness:doctor-buddy-agent-harness`, `buddy-changesets:changesets`, `aced:improve-skill` and its `validate.mjs` script, and the `marketplace` skill for a repository-local catalog.
- 621d36d: The plugin references now name `mcp.json` as a plugin's MCP config, the fixed location the build reads, and drop the rule that it must be a symlink to `.mcp.json`.
- 621d36d: The plugin references and the `agentskills-specialist` agent drop claims nothing backs: a fixed `SKILL.md` section template, a 6,000-character limit for every runtime, a `skill.json`, support for Zed, Continue.dev and Cline, `$ARGUMENTS` expanding everywhere, and dated "next minor release" wording. They also call references references, not governances.

## 0.17.0

### Minor Changes

- 08e9790: Add `marketplace update <name>`, which changes one entry a repository's catalogs already list and keeps every field it is not asked to change. Move an entry to a new source (a new git source keeps the old pin), bump `--ref` or `--sha`, set one field such as `--description` or `--category`, or remove one with `--unset`. Each catalog is validated before anything is written, and an update that would introduce an issue writes nothing.

### Patch Changes

- 2dc4e84: Depend on `cyber-agentkit` `^2.0.0`. The docs now name `reference load`, which replaces `reference show`.
- 80582de: Move `commander`, `semver`, `cyber-agentkit`, and `@toon-format/toon` to `devDependencies`. The `universal-plugin` bin already inlines them, so installing the package no longer pulls them in.
- b53f4c8: The `publish-plugin` skill now changes an entry already listed in the marketplace with `marketplace update` instead of editing the catalogs by hand, so curator fields are kept and each catalog is validated before it is written.

## 0.16.3

### Patch Changes

- 3fd0b8c: Include `CHANGELOG.md` in the published package.

## 0.16.2

### Patch Changes

- 7dafe8e: `plugin build` no longer takes minutes on a script that inlines a module with a very long run of identifier characters, such as a base64 source map. The main-guard scan now runs in linear time and skips modules that never use `import.meta`.

## 0.16.1

### Patch Changes

- 7490bca: Depend on `cyber-agentkit` instead of `@cyberuni/agent-harness`, which is no longer maintained. The shipped skills and references now name the `cyber-agentkit` plugin, and `npx cyber-agentkit reference show <name>` reads this package's documents.

## 0.16.0

### Minor Changes

- 0362f45: `marketplace init` and `marketplace add` now write each runtime only the entry sources it installs. Codex takes `path npm url git-subdir`, Copilot CLI `path github url`, and Cursor `path github url git-subdir`. A `github` source becomes a `url` (or `git-subdir`) entry for Codex, and a `git-subdir` on GitHub becomes `github` plus `path` for Copilot CLI, with `ref` and `sha` kept. Entries that cannot be mapped are omitted with a warning naming the entry and the runtime, because one `npm` or `git-subdir` entry makes Copilot CLI refuse the whole marketplace. Copilot CLI and Cursor read the Claude catalog when they have none of their own, so their catalogs are now written whenever the Claude one holds an entry they cannot install. `marketplace validate` reports unsupported sources, including in the Claude catalog for a runtime that falls back to it. The README install section lists which plugins each runtime cannot install.

## 0.15.0

### Minor Changes

- 30858ab: `plugin build --check` writes nothing and exits 1 when a compiled script is `missing`, `stale` or `version`, naming each one, so CI can fail on a committed script that is behind its source without parsing `--dry-run --format json`. `--dry-run` alone still exits 0.
- 104a784: A script entry can set `alias` and `keepNames` for its bundle: `{ "source": "src/a.ts", "alias": { "jsonc-parser": "jsonc-parser/lib/esm/main.js" }, "keepNames": true }`.

### Patch Changes

- 30858ab: `plugin build` now writes invisible characters in a compiled script's string, template and regular-expression literals as `\uXXXX` escapes, so a script that inlines a dependency such as `yaml` passes invisible-Unicode skill checks. It warns, naming the file, line and code point, about any it cannot escape.
- 104a784: `plugin build` no longer fails a script entry whose inlined code dynamically imports a module it already inlines, or calls `import(variable)`.

## 0.14.1

### Patch Changes

- ebf7ebe: The `publish-plugin`, `marketplace`, and `doctor-universal-plugin` skills now name `cyberuni/cyberplace` as the default shared marketplace, replacing the retired `cyberuni/marketplace`.
- fb60407: `plugin build` now names the tsconfig file and the `extends` path when rolldown cannot load one, and says to add `.json`, instead of reporting only `Tsconfig not found`.
- ebf7ebe: `publish-plugin` now checks whether the target marketplace takes pull requests at all. With only read access, it reads the target's workflows and Contributing section live; for a curated catalog that closes outside PRs or takes submissions by form, it drafts the entry in that catalog's own shape and hands over the submission link instead of opening a PR.
- 490dd69: `plugin build` now keeps only the entry's main guard when a script entry imports another script that is itself a CLI. Inlined modules share the compiled file's `import.meta.url`, so before this every inlined CLI ran alongside the entry's.

## 0.14.0

### Minor Changes

- 2fa9ef4: `plugin build` adds the pnpm skill name beside each `/<plugin>:<skill>` reference in a skill's Markdown: `` `/my-plugin:doctor` (pnpm install: `pnpm-my-plugin-doctor`) ``. pnpm links a skill as `pnpm-<package>-<skill>` (a scoped `@scope/name` becomes `pnpm-@scope+name-<skill>`), so the plugin-qualified name alone resolves to nothing there. Authors still write the reference once. The name comes from the plugin root's `package.json`; references to other plugins or unknown skills, fenced code, and already-rewritten references are left alone.

## 0.13.0

### Minor Changes

- d89e609: `plugin build` compiles skill script entries into self-contained `.mjs` files. Declare them under `extensions["org.cyberuni.universal-plugin"].scripts`, mapping an output path to a source (`"skills/doctor/scripts/doctor.mjs": "src/skills/doctor.ts"`, or `{ "source", "command" }`). Each entry is compiled with rolldown: Node built-ins stay imports and everything else is inlined, so the script works from a skill that pnpm links or copies on its own. Commit the output.
  
  - Each compiled file embeds `globalThis.__SKILL_SCRIPT__`: the package and bin that ship the plugin, the version from `plugin.json`, and a map from every declared command path to its entry.
  - `--dry-run` reports each committed script as `unchanged`, `missing`, `stale` or `version`. `doctor` reports a missing or stale one as `stale-script`. A script behind only on its embedded version is `version-drift`, which `publish check-version` now checks, so one file is never reported twice.
  - A compiled script over 150 KB warns that the skill should call the installed CLI instead.
  - `plugin version` stamps the new version into each compiled script's header, and nothing else in it. Pins inside compiled code are left to the build.
- 517d001: Add `publish check-version`, a read-only check that fails when the `packagePath` `package.json`, `plugin.json`, the derived vendor manifests, the repository catalogs, or the skill `npx`/`upx` pins carry different versions, naming each file left behind. `doctor` now reports one `version-drift` finding per such file, and offers to add the check to the repository's verify script or CI.
- ec08877: `plugin init --npm` copies the package `version` into the `plugin.json` it writes, and in a changesets repository wires the root `version` script (`changeset version && universal-plugin plugin version --from-package --root <plugin-root>`) plus a `universal-plugin` devDependency. A custom `version` script is left alone and init prints the line to add. A script still running `publish sync-version` is told to switch.
- b105a4d: `plugin version` is now the single version stamp. One call writes the version into `plugin.json`, the `packagePath` `package.json`, the `npx`/`upx` pins in every skill file (scripts included), `.plugin/pins.json`, and each authored `mcpServers` entry marked `pinToPluginVersion`, then re-derives the vendor manifests. It takes the number from a release type, an explicit version (semantic-release's `prepareCmd`), or the new `--from-package` (changesets and release-please). Where `packagePath` is declared, a release type is refused, because the release picks the number.
  
  `plugin build` no longer decides any version: a marked `mcpServers` entry is copied as authored and only its marker is stripped. `plugin bundle` and `publish sync-version` are deprecated aliases that warn, and are removed in the next minor release. `publish check-version` and `doctor` report a place holding `0.0.0-development` as unstamped rather than as drift, and compare the marked `mcpServers` pin too.
- d89e609: `plugin build` warns on a relative Markdown link in a skill that climbs out of the skill folder (`../../readme.md`). pnpm links or copies each skill folder on its own, so such a link resolves to nothing there. `doctor` reports it as `skill-link-escapes`.

### Patch Changes

- ab48ed1: Fix universal-plugin's own skill scripts when pnpm copies a skill instead of linking it. The six that run a CLI command (`plugin build`, `plugin init`, `plugin version`, `marketplace add`, `marketplace init`, `marketplace validate`) call the installed CLI (`pnpm exec universal-plugin`), else `npx universal-plugin@<version>` pinned to the plugin's version. `doctor`, `rewrite-upx` and `install-docs` are self-contained. `doctor` now accepts a `$schema` only when it is hosted on `agent-plugins.org`, not a URL that merely mentions the name.
- d5e6c0d: `plugin build`, `plugin version`, `publish sync-version` and `plugin init` now write JSON in the format the file already has: its indentation, line ending, trailing newline, and the original text of every value they leave unchanged, so an array a formatter collapsed onto one line stays there. A new file, or one with no indentation to read, takes the indentation `.editorconfig` sets for it.
- ca9abcb: Document in the `plugin-design` reference that `rules` is for the HCF of all agents only, and that role- or task-scoped guidance ships as a reference loaded on demand.

## 0.12.2

### Patch Changes

- d3650b6: Fix stale and dangling references in the shipped skills and the agentskills-specialist agent: point skills at `doctor-universal-plugin`, link ADRs by URL, state current rules instead of migration-relative ones, and drop the project-specific commit and memory rules from the agent.

## 0.12.1

### Patch Changes

- da18173: Depend on `@cyberuni/agent-harness` `^0.5.0`. That release ships the `agent-harness` CLI, so `npx @cyberuni/agent-harness reference show <name>` reads this package's documents without a version pin.
- 1904555: Point reference loading at the `cyber-agent-harness` plugin. The `reference` skill moved there from `buddy-agent-harness` in buddy-agent-harness@0.20.0, so the shipped skills and references now name `cyber-agent-harness`, and the plugin declares it as a dependency.

## 0.12.0

### Minor Changes

- c82b27b: `plugin build` now checks each declared dependency against the marketplace catalogs it refreshes. A bare dependency the catalog does not list, or one qualified with a marketplace the catalog does not allow in `allowCrossMarketplaceDependenciesOn`, warns and names the fix. Pass `--strict-dependencies` to fail the build on it instead. A dependency that declares a `source`, such as `{ "name": "cyber-asana", "source": { "source": "npm", "package": "cyber-asana" } }`, is listed in the catalog for you.
- 602e1c8: `plugin build` no longer warns about a dependency qualified with the catalog's own name, such as `cyber-asana@uip-pods-local`, when the catalog does not list it. Only a plain dependency (a bare name, or an object with no `marketplace`) has to be listed in the catalog. Naming a marketplace is an explicit choice by the author.
- f87bfc8: `marketplace validate` now checks, in the Claude catalog, that each listed plugin's dependencies can resolve from it. A plain dependency (a bare name, or an object with no `marketplace`) the catalog does not list is an issue, and so is a dependency on another marketplace that the catalog does not allow in `allowCrossMarketplaceDependenciesOn`. It reads what is on disk: an entry's own `dependencies`, and the manifest of a plugin at a `./` source. `marketplace init --force` now keeps a catalog's `allowCrossMarketplaceDependenciesOn` when it regenerates the file.
- b0558cd: The `publish-plugin` skill now reads the plugin's dependencies. A plain dependency the target marketplace does not list is listed in the same PR, or the skill stops and asks for it to be published first. A dependency on another marketplace gets an offer to add it to the catalog's `allowCrossMarketplaceDependenciesOn`.

## 0.11.3

### Patch Changes

- 4a0e9ac: `doctor` no longer reports `com.github.copilot/` as stale after a rebuild. It compares the newest file in the directory against `plugin.json`, because a directory's own mtime does not move when its files are rewritten in place.
- 4a0e9ac: `publish sync-version` now re-derives the vendor manifests after it moves the version, the same way `plugin version` does, so they no longer keep the old number. Pass `--no-build` to skip that step when your release script runs `plugin build` itself. The `version` and `doctor-universal-plugin` skills now name `build-plugin` as the follow-up step.

## 0.11.2

### Patch Changes

- c8b81c8: `plugin build` no longer writes Codex custom prompts to `~/.codex/prompts/`. Codex invokes plugin skills natively with `$name` or `/skills`, and its custom prompts are deprecated and no longer read, so the build now writes nothing outside the plugin tree. You can delete prompts that an earlier build left in `~/.codex/prompts/`.
- 642f70e: `plugin build` now leaves a component path out of a vendor's derived manifest when that vendor has no such component, and warns: `codex has no "agents" component — the path is left out of .codex-plugin/plugin.json`. Codex reads `skills`, `commands`, `apps`, `hooks`, and `mcpServers`; Cursor reads `skills`, `commands`, `agents`, `rules`, `hooks`, and `mcpServers`; Claude Code reads every component except `rules` and `apps`. A `harnesses.<vendor>` override is never filtered. `doctor` reports the case as `unsupported-component`.

## 0.11.1

### Patch Changes

- d8bfd5b: Skills now load references with the `reference` skill in the `buddy-agent-harness` plugin, which replaces its `load-reference` skill. The line reads "Load `plugin-design` with the `reference` skill in the `buddy-agent-harness` plugin."

## 0.11.0

### Minor Changes

- 55fdc24: Remove the retired `governance` command. `governance show` and `governance list` are now unknown commands. Use `buddy-agent-harness reference show|list|search`, or the `load-reference` skill in the `buddy-agent-harness` plugin, to read the same documents.

### Patch Changes

- dd275ba: `plugin init --scaffold` creates `references/` instead of `governances/`, the folder `buddy-agent-harness reference` reads.
- 4ad2dc8: `prepare` now reads installed plugins the way each harness records them. It reads Claude Code's version 2 `installed_plugins.json` by plugin name and scope, and it reads Copilot CLI's `installed-plugins` folders and the Codex plugin cache. Plugin paths come from `@cyberuni/agent-harness`, which honors `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, and `COPILOT_HOME`.
- 4ad2dc8: The vendor registry no longer carries `globalManifest` or `globalPluginDir`, and Cursor's local plugin folder now comes from `@cyberuni/agent-harness`. `plugin install` for Cursor therefore honors the harness's config directory. A `localPluginDir` in `~/.agents/universal-plugin-vendors.json` still wins.

## 0.10.0

### Minor Changes

- e0b672d: A new `build-plugin` skill is the entry point for `plugin build`. It runs the project's own build script when one exists, and otherwise the CLI shipped beside it through `scripts/build.mjs`, so nothing is downloaded. It reads the vendor and catalog rows back, reports each warning about something a vendor cannot represent, and hands a `built 0` result to `doctor-universal-plugin`.
- 738df81: `marketplace add` lists a plugin the repository does not hold, so a repository can curate a marketplace instead of only publishing its own plugins. One positional says where the plugin lives and is read by shape: a `./` path, an `owner/repo` slug, a git URL, an npm package (`npm:pkg` or `@scope/pkg`), or `<plugin>@<marketplace>` — with `--path`, `--npm`, `--github`, `--url`, and `--from-marketplace` to force the reading where `owner/repo` and a relative path collide. Nothing is fetched: metadata comes from a path's own `plugin.json`, an installed `node_modules` copy, the entry being copied, or the `--description`/`--version`/`--homepage`/`--repository`/`--license`/`--keywords` flags. A `<plugin>@<marketplace>` entry is resolved from a marketplace the runtime has already added, or from `--from <dir>`. A source that is relative to *that* marketplace is rewritten rather than copied, against the origin the runtime recorded for it or its clone's own git remote: `./plugins/aced` in `cyberuni/cyberplace` becomes `{ "source": "git-subdir", "url": "https://github.com/cyberuni/cyberplace.git", "path": "plugins/aced" }`, and an entry at the marketplace root becomes `github` or `url`. An entry only reaches a catalog whose runtime resolves that source — npm goes to Claude Code and Codex, and Copilot CLI and Cursor are reported `skipped` with the reason rather than written a source they refuse.
  
  A regeneration no longer discards the entries it did not derive. `marketplace init`, `plugin build`, and `plugin init` keep an entry whose source is not a local path, and keep a non-local source on a plugin they *do* discover while refreshing its derived metadata — so a plugin distributed through npm is not rewritten to a repository path holding gitignored build output, and `add` and `init` compose on one repository. A local-path entry discovery no longer finds is still dropped.
  
  The `marketplace` skill is now a gateway over three routes (`init`, `add`, `validate`), each with its own reference, and ships a `scripts/add.mjs` wrapper.
- 2ba0e9c: Retire `governance` and the build's governance copies in favor of `buddy-agent-harness reference` and its `load-reference` skill.
  
  - `governance show` and `governance list` no longer read documents. For this release they print the replacement (`buddy-agent-harness reference show <name>`, or the `load-reference` skill in the `buddy-agent-harness` plugin) and exit 1. The next release removes the command.
  - `plugin build` no longer copies governances into `skills/*/references/governances/`, and `plugin build --check` is gone. Remove `--check` from CI; it now fails as an unknown option.
  - The documents this package owns (`plugin-design`, `slash-invocation`, and a `universal-plugin` pointer to `plugin-design`) ship under `references/` instead of `governances/`, so `reference show` finds them in any project that depends on `universal-plugin`.
  - The `init-universal-plugin` skill loads `plugin-design` through the `load-reference` skill.

### Patch Changes

- c430c4a: `publish sync-version` no longer requires `packagePath`. With none set in `.agents/universal-plugin.json`, it reads the `package.json` at the plugin root, so a single-package repository where `package.json` sits beside `plugin.json` needs no config file. It fails only when that file is missing too, and the error names both places it looked. An explicit `packagePath` still wins.

## 0.9.0

### Minor Changes

- 8fde5f7: `plugin build` copies each governance into the skills that use it, so a skill reads its rule sets from disk instead of running `npx <pkg> governance show <name>` at run time — no registry lookup per read, and no network while the skill works. The `.md` files already in `<skill>/references/governances/` declare which governances that skill uses; the build rewrites each from the package that owns it, copies the governances those reference, transitively, and rewrites every `governance show <other>` pointer inside a copy into an instruction to load the sibling copy. The build fails when a declared file names no governance, when a referenced one has no copy to point at, or when `SKILL.md` does not list a copy under References. Commit the copies — a git-sourced install has no build step — and run the new `plugin build --check` in CI, which writes nothing and exits non-zero naming each copy that differs from its source.
- 7836787: Rename the `doctor` skill to `doctor-universal-plugin`. Other plugins ship their own `doctor` skill, and the bare name collided when more than one was installed — `buddy-agent-harness` already resolved this by namespacing its own as `doctor-buddy-agent-harness`. Invoke it as `/universal-plugin:doctor-universal-plugin`; the CLI's own next-step hints now name that too.

## 0.8.0

### Minor Changes

- cbda7c2: `config get --key packagePath` now reads `packagePath` instead of rejecting it. `--format json` prints the declared path as a JSON string, relative to the plugin root, or `null` when no npm package is declared. `plugin version`, `publish sync-version`, and `config get` share one reader, so they cannot disagree about a declaration. `config add --key packagePath` is still rejected: the key is a string, not a plugin-registered array.
- 1eab810: Move the `upx` runner into its own package, `@repobuddy/upx`.
  
  A generic package runner is broader than this package's build/derivation charter — a placement note
  in the spec has said so since it landed. It also made the wrong trade for `upx` itself: the runner's
  value is *install once globally, use everywhere*, and that install should be small, so requiring
  `npm i -g universal-plugin` to get a runner word worked against it.
  
  Nothing about `upx`'s behavior changed, and the emitter side stays here: `plugin bundle --runner upx`,
  the `adopt-upx` skill, and `upgrade-plugin`'s runner-word handling all still live in this package.
  Their coupling was always to the *word* `upx`, never to its code.
  
  **Install `@repobuddy/upx` directly** — `npm i -g @repobuddy/upx`. The `upx` bin on this package now
  re-exports it so existing global installs keep working, and prints a deprecation notice on `--help`
  (never on a normal call — `upx` is a transparent exec wrapper). It will be removed in the next major.
- 49f1036: Add `universal-plugin plugin validate`, which checks the root `plugin.json` without building anything. It reports every problem in one pass, in two groups:
  
  - **Schema violations** against the Agent Plugins 1.0.0 schema: `$schema` and `name` are required, `name` must match the schema's pattern, fields must have the right types, and top-level keys the standard does not define are rejected.
  - **Vendor violations**: for example, Codex requires `description` and `version`. `--vendor <id>` limits these checks to one vendor.
  
  An unknown vendor key in `harnesses` is a warning, and `--strict` makes it a violation. Output is TOON by default, with `--format json` and `--full` available. Running `universal-plugin plugin` with no subcommand now validates the current project and lists its declared harnesses, instead of printing help.
  
  A manifest without `$schema` now fails `plugin validate`. `plugin build` does not check `$schema` and still accepts it. `plugin init` already writes `$schema`.

### Patch Changes

- a40d5b0: `doctor` now reads `packagePath` only from `.agents/universal-plugin.json`, resolved from the plugin root — the same file and base `plugin version` and `publish sync-version` use. It no longer falls back to `extensions["org.cyberuni.universal-plugin"].packagePath`, which the CLI never honored, so doctor could pass a plugin that `version` still treated as not shipping to npm. A `packagePath` declared in the manifest extension is now reported as `misplaced-package-path`.
- f0be1fa: `doctor` now accepts a repeatable `--marketplace-root <path>` flag to also validate a separately-cloned shared marketplace repository (e.g. a local clone of `cyberuni/marketplace`) — previously only the plugin's own repository root was checked, so a bad entry that reached the shared catalog another way went unnoticed. A named `--marketplace-root` that does not exist is reported as `marketplace-root-missing` instead of being silently skipped.
- 0211cae: State the CLI's dependency bundling explicitly in the build config.
  
  `dist/cli.mjs` already shipped with its runtime dependencies inlined, and that is what lets the
  shipped skill launchers run from an installed plugin directory at all — those directories are copies
  of a source checkout, so their `node_modules` is absent or incomplete. The build now declares that
  intent through an explicit `deps.alwaysBundle` block rather than relying on it incidentally, so a
  dependency added later cannot quietly become external and break the launchers.
  
  `@repobuddy/upx` is deliberately excluded. It is reachable only from the separate `bin/upx.mjs` shim,
  which is not a build entry, so the `upx` bin still resolves it at runtime from an installed tree.
- becd7ef: Fix `plugin build` ending with a next-step hint for `universal-plugin plugin validate`, a command that does not exist yet. A build that refreshed a marketplace catalog now points at `universal-plugin marketplace validate` (with `--root` for that repository), and any other successful build points at `/universal-plugin:doctor`.
- 2469986: Fix `universal-plugin --version` (and `-V`) always printing `0.0.0` instead of the installed package's actual version.
- c6304c5: `migrate-plugin` now bundles the package's CLI with tsdown as part of the migration, so the CLI runs from an installed plugin directory that has no `node_modules`. It splits `tsdown.config.ts` into a library config that keeps dependencies external and a CLI config that inlines them through `deps.alwaysBundle`. It then proves the result by running the CLI from an extracted tarball.
  
  The skill also covers plugins that live in a sibling workspace member such as `plugins/<name>/`, merges a colliding readme instead of overwriting it, and notes that `publish sync-version` reads `packagePath` from `.agents/universal-plugin.json`, not from the manifest. It also repoints lint excludes, marketplace sources, and spec paths.
- 1f82ccd: `schema/extension.schema.json` and the `init-universal-plugin` standard reference no longer advertise `packagePath` under `extensions["org.cyberuni.universal-plugin"]`. The CLI never read it there, so a plugin that declared it where the schema said silently fell back to the author-picks release model. `packagePath` lives in `.agents/universal-plugin.json` beside `plugin.json`, as a path relative to the plugin root; a namespace `packagePath` now fails schema validation.
- 4161472: The `doctor` and `publish-plugin` skills now ask the CLI for `packagePath` (`config get --key packagePath`) instead of reading `.agents/universal-plugin.json` themselves, so they cannot drift from `plugin version`. When the CLI is too old to answer, doctor reports `package-path-unknown` and skips `version-drift` and `unreleased-content` rather than guessing.

## 0.7.0

### Minor Changes

- af44d02: `plugin build` now separates "nothing was declared" from "this layout is one I cannot read".
  
  A repository left on the pre-0.6 layout — a top-level `vendorExtensions` block, or a
  `.plugin/plugin.json` shadowing the canonical manifest — derives nothing, and until now that was
  reported as a definitive empty state: `built 0`, exit 0. Chained behind a release script it read as
  success, and a released version silently never reached the vendor manifests.
  
  Deriving nothing from a canonical manifest that genuinely declares no harnesses is still an empty
  result (exit 0), and its stderr now names `/universal-plugin:doctor` as the next step rather than
  `plugin validate`, which has nothing to say about it. Deriving nothing because the layout predates
  this CLI is a failed read: the build exits 1, names the signal it found, and points at `doctor`. The
  check only fires where the target set was already empty, so a project carrying one of those signals
  whose harnesses still derive is unaffected.
  
  `doctor`'s description now covers this case — `built 0`, "nothing to build", the
  `No vendors declared in harnesses` warning, a major upgrade, a leftover `.plugin/plugin.json` or
  `vendorExtensions` — so an agent seeing the symptom routes to the skill that diagnoses it.
  
  Closes #61
- b87c872: `plugin build` now derives the `com.github.copilot/` component tree, so a plugin's agents reach
  GitHub Copilot CLI.
  
  `plugin init` always writes the canonical `$schema`, which puts every plugin this CLI builds into
  Copilot CLI's spec mode. Spec mode reads the runtime's native components — agents, commands, rules,
  `hooks/hooks.json` and `lsp.json` — **only** under `com.github.copilot/`, and no longer from the
  plugin root. The build derived nothing for `copilot-cli`, so every plugin it shipped loaded none of
  them on Copilot CLI, with no warning from anywhere. Skills kept working, which is what made it easy
  to miss.
  
  Authoring does not move. You keep declaring `agents`, `commands`, `rules`, `hooks` and `lspServers`
  at their canonical locations, and the build derives the namespace tree from them: the directory kinds
  are copied — with agents renamed to Copilot CLI's `.agent.md` convention, since the canonical
  `agents/` is the Claude Code-shaped `*.md` and a file under the other name is ignored — the hooks file
  is translated (so a handler Copilot CLI cannot run is now dropped from a
  real derived file rather than reported as ignored at runtime), and a declared `lspServers` **path**
  is copied to `com.github.copilot/lsp.json`. An **inline** `lspServers` map is not delivered — the
  file's top-level shape is undocumented, so the build warns rather than guessing. `skills/` and
  `mcp.json` do not move and are not copied. `com.github.copilot/extensions/` runs the other way: it is
  authored there, passed through untouched, and left alone by `--clean`.
  
  `copilot-cli` now reports `built` at `com.github.copilot/` when it derives any of this, and still
  reports `canonical` at `plugin.json` when the plugin declares none of the moved kinds. Its manifest
  is unchanged — root `plugin.json` still serves it, so a `harnesses.copilot-cli` override and a
  `pinToPluginVersion` MCP entry are still undelivered and still warn. `plugin init --npm` wires
  `com.github.copilot/` into `package.json` `files`.
  
  `doctor` gains `copilot-root-components`: components sitting at the plugin root with no namespace
  copy, which is the shape of the defect above.
  
  Verified against `@github/copilot-linux-x64` 1.0.83; the move landed in Copilot CLI 1.0.80-0. The
  published CLI plugin reference still describes the old layout and is stale. Recorded as ADR-0015,
  with the evidence and its confidence under `.research/copilot-spec-mode-namespace/`.
  
  Closes #67
- c152a2e: Stop vendoring the Agent Plugins Specification manifest schema; ship a schema for only the
  `org.cyberuni.universal-plugin` extension namespace.
  
  The repository carried `schema/v1.json`, a local fork of the upstream Agent Plugins Specification
  v1.0.0 manifest schema. Every `plugin.json` already declares the published schema
  (`https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`), so the fork added nothing on the
  envelope and could only drift from a spec this project does not own.
  
  Upstream deliberately assigns no semantics inside `extensions[<namespace>]`, and that is where all
  of this tool's configuration lives. The file is therefore split along the ownership line: the
  envelope copy is deleted, and the namespace body is retained as
  `schema/extension.schema.json`, now shipped in the package so a consumer resolving these fields
  against an installed dependency can validate against a schema instead of reimplementing the rule.
  
  Validating that namespace for the first time surfaced two defects, both fixed:
  
  - `plugin build` resolved only the string form of a component path. The array and
    `{ "paths": [...] }` forms — both valid — fell through to `./skills/` without complaint, so a
    plugin declaring its skills either way had them silently left underived. All three forms now
    resolve, every declared directory is searched, and a declared directory that does not exist warns
    instead of being replaced by the default.
  - The per-harness override blocks were a closed field set while the build copies each one verbatim
    into the derived manifest. A harness field newer than the schema now rides along rather than being
    rejected.
- e8bdb8a: `plugin build` stamps the plugin's version onto an MCP invocation that asks for it.
  
  A plugin whose MCP server is its own npm package writes `{"command": "npx", "args": ["-y",
  "my-server", "mcp"]}`, and nothing pins it: a consumer on 1.4.0 gets 1.4.0's skills and whatever
  `npx` resolves as latest for the server, so skills and server drift apart silently. The version is
  known at build time and nowhere else — `mcp.json` expands only `${PLUGIN_ROOT}` and `${PLUGIN_DATA}`,
  so a runtime placeholder would reach the client literally.
  
  An `mcpServers` entry now opts in with `"pinToPluginVersion": true`, and the build rewrites that
  entry's package specifier to `<pkg>@<manifest version>`. Opt-in is required and a name match is never
  used — a plugin may publish its server under a package name that is not the plugin's, and
  `npx -y widget-cli` must never be stamped with this plugin's version. The marker is a build
  directive, so it is stripped from every derived manifest and derived MCP file; the authored
  `plugin.json` and `mcp.json` are left as written. Delivery follows the hooks rule: with nothing
  marked, the declaration passes through and nothing is derived; with an entry marked, the pinned map
  is delivered inline when the canonical declared it inline, else as `<vendor-dir>/mcp.json` with the
  vendor's `mcpServers` repointed there.

### Patch Changes

- a286459: `init`: stop the vendor table from reading as though Copilot CLI needs nothing derived.
  
  Copilot CLI has no derived *manifest* — that part was right. But declaring the canonical `$schema`
  puts a plugin in Open Plugin Spec mode, and Copilot CLI then reads its native components (agents,
  commands, rules, hooks) from a `com.github.copilot/` directory rather than the plugin root. The
  table's "Extra requirements: none" cell was the inaccurate one, and it now names the requirement.
  
  Superseded within this release: the build derives that directory now, so the table names the
  requirement as met rather than as tracked.
- 1524e07: `init`: adoption no longer drops Copilot CLI's non-spec root fields in silence.
  
  A pre-0.6 project's root `plugin.json` *was* Copilot CLI's derived manifest, so it carries fields
  like `category` and `tags` that the closed Agent Plugins Spec field set cannot hold. The adopt route
  now enumerates every non-spec field on the pre-adoption root manifest and reports it by name and
  value before overwriting the file, and the losslessness diff includes root `plugin.json` — the one
  vendor manifest that can lose fields, and the one the proof used to skip.
  
  `references/vendors/copilot-cli.md` now records what is actually known about `category` and `tags`:
  Copilot CLI documents both as manifest fields, nothing in its documentation consumes either, and the
  Agent Plugins Spec bars a conformant client from assigning unknown fields meaning — so dropping them
  costs nothing observable. What remains unestablished is written down as open questions rather than
  guessed at.
  
  The field-sorting table also routes a pre-0.6 top-level `vendorExtensions` block explicitly: it is
  the old name for `harnesses`, not an undeliverable field, and dropping it would discard every
  per-harness override the project had.
  
  The Copilot CLI reference is now settled against the shipped runtime rather than the vendor's field
  table: `category` and `tags` have no `plugin.json` handling at all in Copilot CLI 1.0.83 — the
  manifest validator treats them as unknown-and-ignored — and are real only on a `marketplace.json`
  catalog entry. Adoption therefore folds them into `keywords`, a spec field the validator does know,
  instead of dropping them.

## 0.6.0

### Minor Changes

- 4c15a40: New `universal-plugin marketplace validate` — check the catalogs a repository carries against the
  schema each runtime loads.
  
  A catalog is read at install time, in someone else's terminal, so a broken one is silent here and
  loud there. `validate` moves the refusal to the repository: per target it reports `valid`, `invalid`,
  or `missing` (`--required` makes missing a failure), exits 1 when any selected catalog is invalid, and
  names the key at fault plus the value to write instead — `owner must be an object with a name, not
  string`. The rules are the official Claude Code marketplace schema for Claude Code, Cursor, and
  Copilot CLI, and Codex's own document shape for Codex; a `./` source is also checked for existing on
  disk. Nothing is repaired or written.
  
  The same rules now run wherever a catalog is produced: `marketplace init` validates every planned
  artifact and fails before any write, while `plugin init` and `plugin build` — which fold one entry
  into a file they did not author — report the issues as notes and warnings.
  
  The `marketplace` skill gained the validation step and now refuses to hand-author a catalog.

### Patch Changes

- 4c15a40: Catalog entries now carry manifest metadata in the shape the catalog schema states.
  
  A `plugin.json` written from a `package.json` carries `repository` as `{ type, url }`, and every
  generated entry copied that object through. Claude Code refuses such a catalog —
  `plugins[0].repository: expected string` — so a repository could generate a catalog nobody could
  install from. An npm-shaped `repository` now becomes its URL, with any `git+` prefix removed, and a
  manifest field that cannot be reduced to the type the schema states is omitted rather than written.
- 4c15a40: `doctor` now reports a marketplace catalog its runtime would refuse.
  
  The catalogs sit at the repository root, above the plugin in a monorepo, and each is read at install
  time — so a broken one is silent in diagnosis and loud in a user's terminal. The new `invalid-catalog`
  finding names the key at fault and hands the repair to `/universal-plugin:marketplace`. A missing
  catalog is still not a fault.

## 0.5.0

### Minor Changes

- f3e6979: `plugin build` now keeps the repository's local marketplace catalogs true. Each build re-derives this
  plugin's entry in every catalog the repository already carries, for the vendors it is building, so a
  catalog entry's version follows the canonical manifest instead of drifting from it (ADR-0010 §3,
  ADR-0014). A version move reaches the catalogs in both release models with no extra command, since
  `plugin version` and `changeset version → publish sync-version` both end in `plugin build`.
  
  The refresh creates nothing: a catalog the repository does not carry is not written, and inside one
  it carries, only this plugin's entry changes — the catalog's own fields, its formatting, its
  indentation, and every other plugin's entry stay as they are. `--dry-run` reports the refresh as
  planned. The build output and its JSON gain a `catalogs` list.
  
  Neither generator requires a version on a Codex entry any more. `marketplace init --codex` used to
  fail and `plugin init --vendor codex` used to skip the catalog, both on the belief that Codex keys
  its install cache by the entry's version. It does not: the version comes from the plugin's own
  manifest, and an entry that declares none installs normally (verified against codex-cli 0.147.0,
  `.research/local-marketplaces`, E-CODEX-M15, E-CODEX-M16). The entry still carries the canonical
  manifest's version when there is one, because that is this project's policy.
- d73685a: `marketplace init` now writes Cursor the catalog it actually reads, and every catalog an `owner`
  object.
  
  Cursor's plugins reference documents `.cursor-plugin/marketplace.json` at the repository root, close
  to Claude Code's shape. This project's research had recorded the opposite, so `--cursor` produced a
  `.cursor-plugin/marketplace-submission.json` and a `CURSOR_MARKETPLACE_SUBMISSION.md` handoff. Both
  are gone, replaced by the catalog. Cursor also joins the default target set, and the
  `skipped-default` status it carried no longer exists.
  
  `owner` was emitted as a string, which Claude Code rejects: `claude plugin validate` reports
  `owner: Invalid input: expected object, received string`. It is now an object carrying `name`, plus
  `email` and `url` when the canonical manifest's `author` supplies them. The Claude catalog also
  carries a `$schema` key for editor completion and validation.
- 620f2d0: `plugin build` now translates hooks per vendor instead of copying the canonical declaration through
  unchanged. Cursor gets a derived `hooks.json` beside its manifest with camelCase event names, the
  schema version it expects, and matcher groups flattened into its handler list; Claude Code, Codex,
  and Copilot CLI read the canonical PascalCase file as authored.
  
  A handler the target vendor cannot run — `http` on Cursor, anything but `command` on Codex, `agent`
  on Copilot CLI — is dropped from that vendor's file and warned about, one warning per event and
  handler type, and the build stays green (ADR-0011). A vendor left with no runnable hook at all gets
  no derived file and no `hooks` field.
- d73685a: `plugin init --vendor <id>` now registers the plugin in the repository's local marketplace, writing
  each selected vendor's catalog at the repository root — `.claude-plugin/marketplace.json`,
  `.cursor-plugin/marketplace.json`, and the rest — so the plugin can be installed and tested before
  it is published. `--no-marketplace` opts out.
  
  The marketplace is named after the repository rather than the plugin, `<owner>-<repo>-local`, since
  the catalog sits at the repository root and lists every plugin the repository develops. The entry's
  `source` is the path from there to the plugin. Owner comes from the canonical manifest's author, the
  package that ships it, or the account the repository lives under; without one there is no catalog,
  because every runtime requires it.
  
  Re-running `init` folds the entry into the catalogs already on disk: the marketplace name, the
  owner, and every other plugin's entry stay as they are. The entry's `version` is derived from the
  canonical manifest, never authored, and a version left on an entry whose manifest declares none is
  removed (ADR-0010 §3). A Codex entry is written whether or not there is a version to derive:
  Codex caches a local install under the version the plugin's own manifest carries, never the entry's.
- 37ae40f: Add a `marketplace` skill: generate the repository's own marketplace catalogs, then write the README install section.
  
  `marketplace init` has shipped for a while with no skill in front of it, so nothing surfaced it to an agent. The skill picks targets with the user, runs the generation, verifies it, and offers the install documentation that goes with it.
  
  The install commands were verified by running the CLIs, because the documentation is incomplete and a third-party README was the alternative source:
  
  - **Claude Code, Codex, and Copilot CLI each install from a catalog the repository carries.** Each reads its own path, and all three read `.claude-plugin/marketplace.json`, so one file covers them when a repository wants fewer.
  - **Codex's marketplace verbs exist but are undocumented.** `codex plugin marketplace add` and `codex plugin add` ship in codex-cli 0.147.0 and appear in no vendor page. Codex installs with `plugin add` where Copilot CLI uses `plugin install`.
  - **Codex discovers a catalog by the filename `marketplace.json`** inside a supported directory. `.claude-plugin/` and `.agents/plugins/` are read; `.codex-plugin/`, `.plugin/`, `.github/plugin/`, and the repository root are not.
  - **A shared catalog must carry `owner`.** Claude Code rejects one without it; Codex does not require it and tolerates extra fields, so the Claude shape is the portable one.
  - **Cursor has no repository-local marketplace.** The `--cursor` output is a submission handoff, and `cursor-agent` has no plugin subcommand.
  
  `references/runtimes.md` is the only source of install commands, and every entry carries an evidence ID from `.research/local-marketplaces/`. The skill also documents the Codex local-development loop, where an install is cached by plugin version and a source edit needs a reinstall and a new session.
  
  `scripts/install-docs.mjs` derives the README section from the catalogs on disk, so the marketplace name, plugin names, and repository slug come from the repository. It emits JSON and writes nothing; the skill asks before editing the README.
- aad26dd: Declare plugin dependencies once, and let the build deliver them per vendor. A plugin says what it
  needs under `extensions["org.cyberuni.universal-plugin"].dependencies` — an array of plugin names,
  each optionally `@marketplace`-qualified or given as an object with a semver range or a commit sha.
  Claude Code is the only runtime that reads a dependency, so its manifest carries the declaration and
  the others are built without it, each drop named in a warning. The build stays green. A range written
  into the string form is accepted by the runtime and then discarded, so the build warns once and names
  the object form that is enforced (ADR-0013).
- f6bf784: Add `plugin install` and `plugin uninstall` — put the plugin under development into a runtime, instead of hand-writing a symlink.
  
  Getting a working copy into a runtime meant a symlink per vendor, copy-pasted into every plugin repository's readme. Re-verifying that recipe against the shipped runtimes found both halves wrong: `~/.claude/plugins/local/` does not exist in Claude Code — the path that works is its skills directory, which adopts a plugin and loads it as `<name>@skills-dir` — and Cursor's `~/.cursor/plugins/local/` resolves each symlink and refuses a target outside itself. An author following those two lines got silence from both runtimes and no way to tell why.
  
  `plugin install` installs into every vendor the canonical manifest already declares, `--vendor <id>` narrows it, and `--list` shows the resolved destinations without writing. Each vendor's local plugin directory now lives in the vendor registry alongside every other vendor path this tool knows, so a vendor moving its directory is one line here rather than a stale command in every downstream readme — and a machine with a runtime configured elsewhere can override it in `~/.agents/universal-plugin-vendors.json`.
  
  The mode resolves per vendor, because a single default cannot serve both runtimes: it links where the vendor follows an out-of-tree symlink and copies where it does not, and the result row names the mode each vendor got. `--copy` forces a snapshot everywhere; `--link` forces a link and fails a vendor that will not load one, rather than quietly copying when a live link was asked for. Codex and Copilot CLI scan no local directory at all and report as `unsupported`, with their marketplace route named.
  
  Re-running replaces this plugin's own earlier install rather than stacking; a destination another plugin owns is refused until `--force`. `plugin uninstall` applies the same ownership test, and reports a destination that was never installed rather than failing. Both refuse to run against a vendor whose derived manifest was never built, pointing at `plugin build`.
  
  Recorded as ADR-0012, with the verified per-runtime facts and their confidence in `.research/local-marketplaces/`.
- 50a9c82: Record the version policy as ADR-0010, and give `doctor` the check it obliges.
  
  The canonical `plugin.json` owns a plugin's version; every other version-carrying artifact — the per-vendor manifests, the repository-local marketplace catalogs, the `npx`/`upx` pins in `skills/**` — derives from it and is never authored by hand. Who picks the next value splits on `packagePath`: without one the author picks, through `plugin version <bump>`; with one the release picks, and `publish sync-version` carries the number from `package.json` into the manifest.
  
  A marketplace entry's version is copied from the canonical manifest of the plugin its `source` resolves to. Where a runtime lets both the entry and the manifest carry one, the manifest wins — Claude Code documents that it overrides the entry silently — so a generated entry is never the number that decides anything, and never a number a human edits.
  
  `doctor` gains `unreleased-content`. A runtime keys its plugin cache on the version, so content committed after the commit that set the current one never reaches a consumer who already installed the plugin, and neither side is told: the author sees a successful push, the consumer sees "already at the latest version". The check compares the shipped paths against that commit. It stays quiet on uncommitted work, on a plugin that declares `packagePath` — there the release picks the number — and on a tree with no git history. Alongside it, `doctor` now reads `packagePath` from `.agents/universal-plugin.json`, where the CLI reads it, so `version-drift` fires for the repositories that actually declare one.

### Patch Changes

- d998e13: Resolve `--root` to an absolute directory, and stop re-joining a workspace-relative root onto a cwd already inside it
  
  In a pnpm monorepo a package is named by its workspace-relative path, so `--root packages/pods`
  run from inside `packages/pods` resolved to `<repo>/packages/pods/packages/pods` — a directory
  that does not exist — and `plugin build` reported `No plugin.json found` against that doubled
  path (#43). Every command taking `--root` now resolves it against the cwd and, when the re-joined
  path is missing while the cwd already ends with the given path, uses the cwd — the package that
  was named.
  
  `--root` also resolves to an absolute path in every case now. A relative root previously flowed
  through unresolved, so `No plugin.json found at ../empty` named a fragment rather than the
  directory searched, and `plugin init --root .` derived the plugin name from `path.basename('.')`
  instead of the directory's own name.

## 0.4.0

### Minor Changes

- 0d9136b: Replace the `plugin` gateway skill with four verb-shaped skills: `init`, `doctor`, `version`, and `remove-plugin`.
  
  The gateway routed six operations behind one name, and no single name covers that set. `init` reads as first-time setup, which is wrong for deleting a manifest; `plugin` is a noun that says what the skill is about and never what it does. One description that has to trigger on "convert this to the open standard", "bump the version", and "delete the generated manifests" is a weaker match for each than three focused ones.
  
  Each skill is now scoped by the object it touches, which is also what keeps them from competing for the same asks:
  
  - **`init`** — the manifest's declaration: create, adopt, update. Runs five phases (survey, classify, confirm, apply, verify), where confirm is the gate the old gateway lacked: adoption turns files the user maintains into build output, and that needed approval it never asked for.
  - **`doctor`** — read-only diagnosis. Reports what is declared, unbuilt, stale, hand-edited, drifting, or shadowing, and hands every repair to the skill that owns it.
  - **`version`** — the released number, in both release models: changesets-decided and carried in by `publish sync-version`, or moved directly by `plugin version`.
  - **`remove-plugin`** — the artifacts: derived manifests, a stale `.github/plugin/plugin.json`, a shadowing `.plugin/plugin.json`, or the whole plugin behind a confirmation.
  
  Also in this change:
  
  - `scripts/init.mjs` and `scripts/version.mjs` run their CLI verb from the copy shipped beside the skill, so neither a scaffold nor a release number needs a network fetch.
  - `doctor` ships `scripts/doctor.mjs`: it composes `plugin build --dry-run --format json` with the filesystem facts build cannot see — missing and stale derived manifests, a shadowing `.plugin/plugin.json`, version drift between the two authored numbers — and emits one JSON object. It stays a thin composition so it folds into `plugin validate` when that command lands, rather than competing with it.
  - Each skill carries a README.
  - One reference per vendor, read only when that vendor is enabled, replacing the vendor columns the create reference carried inline.
  - A frontmatter reference documenting `invocation-policy`, including the part that surprises people: the build rewrites the authored `SKILL.md` to carry the derived flags.
  - The create reference no longer claims `plugin build` is unavailable — it has shipped, and the reference now names its flags and the warnings worth reading.
  - The vendor references state plainly that the build does not translate hook event names across the PascalCase/camelCase divide, which it does not (tracked in #41).
  
  ADR-0009 records the split and supersedes the single-gateway reach rule in `spec.md` and `plugin/version/`.
- 4e0e5ee: Emit TOON as the default output format
  
  Every command's `--format` help named `toon` as its default, and the AXI output
  contract (ADR-0003) requires it, but the implementation printed aligned ASCII
  tables and padded field lists. Commands now encode their result with
  `@toon-format/toon`, so `plugin build`, `plugin init`, `plugin version`,
  `plugin bundle`, `config add`, `config get`, `governance list`,
  `marketplace init`, and `publish sync-version` emit parseable TOON on stdout.
  
  `--format json` is unchanged. `governance show` still prints the document body,
  which is text rather than a record. Each default payload keeps its minimal row
  schema and its pre-computed aggregate summary, so the counts a script matched
  before are still there.

### Patch Changes

- a7fa800: Document how a skill runs a CLI its own plugin ships.
  
  The npx-and-upx page already named importing in-process as the only complete fix for the runner's cost, and put it at the top of the "choosing a runner" table. It did not say how a skill reaches that code when the skill file and the package both sit in a plugin cache.
  
  It now records the launcher pattern: a script in the skill's own `scripts/` directory that resolves the package from `import.meta.url` and imports the bin, invoked as `node scripts/<name>.mjs`. Four requirements come with it, each with its own failure mode: resolve from the script rather than the working directory, keep `node` in front of a file that ships without an executable bit, publish to npm when the CLI has dependencies, and keep a pinned `npx` fallback that is regenerated at release.
- dda4bca: Ship the MIT license file in the package
  
  `package.json` and `plugin.json` both declared `"license": "MIT"`, but no license
  file existed, so the published tarball carried the declaration without the terms
  and the readme's license link pointed at a file that was never there.

## 0.3.1

### Patch Changes

- b0da34d: Stop deriving `.cursor/commands/*.md` mirrors of skills
  
  The build wrote a copy of every user-invocable skill body to
  `<root>/.cursor/commands/<name>.md`. Cursor does not need it: a plugin's
  `skills` path is loaded directly, and a user invokes a skill by typing `/` and
  searching for it. Cursor also expresses explicit-only invocation natively with
  `disable-model-invocation`, which the build already writes into SKILL.md — so the
  mirror was a redundant second copy of the same content, dropped into the plugin's
  own working tree.
- 13879cc: Derive universal-plugin's own vendor manifests instead of hand-maintaining them
  
  The package shipped `.claude-plugin/`, `.cursor-plugin/`, and `.codex-plugin/`
  manifests that were written by hand and never regenerated, because the canonical
  `plugin.json` declared no `harnesses`. They had drifted to `version` `0.2.0` and
  still carried the retired `vendors` and a `assets` path pointing at a directory
  that does not exist — so every runtime reading a vendor manifest saw a stale
  version. Declaring the four harnesses lets `universal-plugin plugin build`
  produce them, and the regenerated files now track the canonical version.
- 7c026fb: Regenerate the vendor manifests during `changeset version`
  
  The release chain synced the canonical `plugin.json` and stopped there —
  `publish sync-version` writes exactly one row, so `.claude-plugin/`,
  `.cursor-plugin/`, and `.codex-plugin/` kept whatever version they were last
  committed with. The repo's own manifests had drifted a full minor behind as a
  result. The root `version` script now runs `plugin:build` after the sync, so
  every release derives the vendor manifests from the freshly synced version.

## 0.3.0

### Minor Changes

- e9a31ce: Add `universal-plugin marketplace init` for deterministic repository-local marketplace metadata.
- 8fb8297: `plugin build` no longer derives a manifest for `copilot-cli`. Copilot CLI searches
  `.plugin/plugin.json` → `plugin.json` → `.github/plugin/plugin.json` → `.claude-plugin/plugin.json`
  and takes the first match, so the canonical root `plugin.json` always shadowed the
  `.github/plugin/plugin.json` we were emitting — that file was never read. Copilot CLI has consumed
  Open Plugin Spec v1 manifests since v1.0.74, so the canonical manifest serves it directly. The
  vendor is now reported with status `canonical`, and a `harnesses["copilot-cli"]` override warns that
  it has no delivery path (the canonical schema is closed to vendor-only fields).
  
  Delete any stale `.github/plugin/plugin.json` from a previous build; it was inert.
- 8dfffbd: Derive vendor slash-command artifacts from skill invocation policies.
- b50b9c8: The `plugin` skill now detects existing plugins on invocation. When a project has a vendor-specific
  manifest (`.claude-plugin/`, `.cursor-plugin/`, …) or already ships public skills but has no
  canonical root `plugin.json`, the gateway offers to adopt the open Agent Plugins Specification. The
  lossless conversion procedure lives in the new `references/adopt.md`. Repo-private agent config
  (`.claude/skills/`, `.agents/skills/`) is excluded from detection.
- ab6ff25: New `universal-plugin plugin version <major|minor|patch|premajor|preminor|prepatch|prerelease|x.y.z>`
  moves a plugin's version. A version lives in up to five places, but only two of them are
  **authored**: the canonical root `plugin.json` and, when `.agents/universal-plugin.json` declares a
  `packagePath`, that `package.json`. The rest — the per-vendor manifests, the local marketplace
  catalogs, and the `npx`/`upx` pins in `skills/**` — are **derived** by commands that already exist.
  So the verb writes the authored pair and then calls `plugin build`'s own writer to re-derive, rather
  than becoming a second writer for files `build` owns.
  
  `--preid <id>` picks the prerelease identifier, `--force` allows a version that does not advance,
  `--no-build` skips re-derivation, and `--dry-run` reports the plan without writing. Every guard —
  missing manifest, a relative bump with no current version, an unknown bump argument, a
  non-advancing target, a declared `packagePath` whose `package.json` is absent — fails loud and
  leaves the tree untouched.
  
  `publish sync-version` keeps the opposite direction (a changesets-decided number flowing
  `package.json` → manifest) with its behavior unchanged, but now shares the new applier so the two
  directions cannot drift apart.
  
  The shipped `plugin` gateway skill gains a matching route — `references/version.md` — so an agent
  asked to bump a plugin's version finds the verb instead of hand-editing a `version` field. Its
  route table previously covered create / adopt / inspect / update / delete, none of which is moving
  the version. The skill description now names the version triggers explicitly, and the reference
  routes changesets repos to `publish sync-version` rather than to the new verb.
- 36d05fc: Shorten the bundled skill names by dropping the redundant `universal-plugin` half — the plugin
  namespace already supplies it. `universal-plugin` → `plugin`, `publish-universal-plugin` →
  `publish-plugin`, `upgrade-universal-plugin` → `upgrade-plugin`, `migrate-universal-plugin` →
  `migrate-plugin`. Invocation becomes `/universal-plugin:plugin` instead of
  `/universal-plugin:universal-plugin`. `adopt-upx` is unchanged.
  
  **Breaking for name-pinned installs.** Installing the whole plugin is unaffected — the marketplace
  entry resolves the package directory and discovers skills from `skills/`, so nothing there refers to
  a skill by name. But a per-skill install pinned the old name, and that path is gone:
  
  ```bash
  # before
  npx skills add cyberuni/universal-plugin --skill upgrade-universal-plugin
  # after
  npx skills add cyberuni/universal-plugin --skill upgrade-plugin
  ```
  
  Update the `skills` key and `source` path in your `skills-lock.json`, or re-run `skills add` with the
  new name. No aliases are shipped for the old names.
- e2a57e1: Add `upx`, a local-first package runner, as a second lean bin.
  
  `upx <pkg>@<range> [args…]` resolves the requested semver range against installed packages —
  walking `node_modules` from the cwd up through its ancestors (nearest wins), then the global
  `npm root -g` store — and spawns the matching binary directly, roughly 10× faster than `npx`
  (which pays ~1s of registry resolution per call even when cached). On a miss it falls back to
  `npx` with the spec exactly as given, printing a one-line stderr notice. It is a transparent
  exec wrapper: the child owns stdout/stderr and its exit code; `upx` installs nothing and writes
  nothing to `node_modules` or the global store. A dist-tag (`pkg@next`) goes straight to `npx`.
  
  Also adds `plugin bundle --runner <npx|upx>`: omitting it preserves each skill reference's
  existing runner word while re-pinning the version; `--runner upx` opts a release into emitting
  `upx` references.

### Patch Changes

- d28501c: Synchronize local Codex marketplace entry versions with canonical plugin manifests.
- df326ae: `plugin init --npm` now always wires the open-standard base — the canonical root `plugin.json` and
  `skills/` — into `package.json` `files`, whatever `--vendor` targets are named. Previously the base
  was tied to vendor selection, so a default `--npm` run wired `.claude-plugin/plugin.json` and
  `skills/` but never the canonical manifest, and the published package shipped a Claude Code plugin
  rather than a standard one. Vendor-derived manifests are added on top of the base, never in place
  of it.
- 454267e: Restructure the `plugin` skill as a gateway. The Create, Inspect, Update, and Delete procedures
  moved out of `SKILL.md` into `references/create.md`, `references/inspect.md`,
  `references/update.md`, and `references/delete.md`. `SKILL.md` now carries only the trigger,
  prerequisites, and a routing table, so an agent loads one operation's procedure instead of all four.

## 0.2.1

### Patch Changes

- 7c92d8e: Mark the CLI bin shim as executable so it runs directly after install.

## 0.2.0

### Minor Changes

- c6bc08a: Add `publish sync-version` command to sync the `version` field in `.plugin/plugin.json` from the npm package declared by a new `packagePath` field. Run `universal-plugin publish sync-version` after `changeset version` to keep the plugin manifest version in sync with the npm package. Also fixes the `build` command to strip `packagePath` from generated vendor manifests.
- 1100fa3: Add initial `universal-plugin` CLI with cross-vendor plugin management commands.

  New commands:
  - `prepare` — diffs the current vendor's installed plugins against the last snapshot and writes pending cross-vendor sync actions to state.
  - `sync apply <actionId>` — executes a pending install, update, or remove action using the target vendor's registered CLI command (or emits a manual instruction when none is configured).
  - `governance show <name>` / `governance list` — resolves and displays governance files by scope (global → project).
  - `asset-store` — manages the local store of downloaded plugin assets.
  - `self-update` — rewrites `universal-plugin` version pins in hook files when a newer version is detected.
  - `clean` — removes the local asset store directory.

  Supporting modules added: state file schema with tolerant reader and mutation helpers, vendor registry with bundled defaults and user-override support, source registry with store-path derivation for npm / GitHub / GitLab / URL sources.
