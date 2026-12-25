# config — the plugin-registered config command group

The `config` command group reads and writes **keyed configuration entries** into
`.agents/universal-plugin.json` — the file `universal-plugin` already uses for its own config
(`packagePath`). Plugins write entries at **install time**; consumers read them **lazily**
at delegation time, so cross-plugin discovery needs no per-session load.

- [`add/`](./add/README.md) — `universal-plugin config add --key <key> --entry '<json>'` appends an
  entry to the array at `<key>`, or replaces the element whose `name` matches (idempotent for
  re-installs).
- [`get/`](./get/README.md) — `universal-plugin config get --key <key>` reads the array at `<key>`.

Each key holds an **array of free-form entry objects**. The CLI does not enforce an entry schema
beyond valid JSON and a required `name` field (the merge key `add` dedupes on) — each key's own
schema is owned by its consumer (e.g. the SDD plugin defines what an `sdd-plugins` entry must carry).
Known consumer keys include `marketplaces`, owned by the `publish-plugin` skill: the marketplace
repositories a plugin publishes to, as `{ "name", "repo" }` entries with `repo` in `<owner>/<repo>`
form (issue #231). An entry with no `repo` whose `name` is a public marketplace the skill lists, as
`{ "name", "version" }`, records a submission there instead of a target (issue #348). The CLI stores
both like any other key; the skill reads them and applies its schema.
Both verbs resolve `.agents/universal-plugin.json` from the current working directory and **preserve
every other top-level key** on write.

**Reserved key.** `packagePath` is the CLI's own config (a **string**, read by `plugin version` and
`plugin version --from-package`, relative to the plugin root), not a plugin-registered array. `config add`
**rejects** `--key packagePath`, failing loud rather than coercing it into config's array shape — a
wrong `packagePath` is fixed by editing the file directly. `config get --key packagePath` **reads** it
as the string it is (reopened for issue #79), so a skill asks the CLI where the npm package lives
instead of re-reading the file and drifting from the CLI's reader.

Follows the AXI output contract ([../axi/](../axi/README.md)).

This is a descriptive group index (no `spec-type` marker) — the behavior lives in the two unit nodes
below.
