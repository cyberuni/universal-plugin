---
name: adopt-upx
description: Use this skill when the user wants to make their skills use upx — the fast local-first package runner shipped as @cyberuni/upx. Trigger on phrases like "make my skills use upx", "adopt the upx runner", "speed up npx calls", "switch to upx", or "rewrite npx pins to upx". Rewrites `npx <pkg>@<version>` references to a caret range on `upx` (`^<major>`, or `^0.<minor>` for a 0.x pin) across one skill, a named set, or every skill in the project.
metadata:
  pin-exempt: true
---

# Adopt upx

Rewrites `npx <pkg>@<version>` references inside `SKILL.md` files to a caret range on `upx` — the
fast local-first runner shipped by `universal-plugin` (see the package
[`readme.md`](https://github.com/cyberuni/universal-plugin/blob/main/packages/universal-plugin/readme.md#upx-the-fast-package-runner) for the `upx` contract).

## When to use

The user wants their project's skills to shell out via `upx` instead of `npx`, for the speed
win on repeated calls. This is an opt-in migration, not a default — see Tradeoff below before
running it broadly.

## Prerequisites

See which packages that provide `upx` are installed globally:

```bash
npm ls -g --depth=0 @repobuddy/upx @cyberuni/upx universal-plugin
```

Then act on what it lists. Only one of these packages can own the `upx` command: npm fails with
`EEXIST` when a second one is installed. Do not pass `--force` to get past it; a later update or
removal of the other package takes the command away again.

| Installed globally | Do |
|---|---|
| `@repobuddy/upx`, the runner's earlier, deprecated name | `npm rm -g @repobuddy/upx`, then `npm i -g @cyberuni/upx` |
| `universal-plugin` | Nothing: it already provides `upx`. To get the current runner, `npm i -g universal-plugin@latest`. Its `upx` bin goes away in the next major; to switch now, `npm rm -g universal-plugin`, then `npm i -g @cyberuni/upx` |
| `@cyberuni/upx` | Nothing |
| none of them | `npm i -g @cyberuni/upx` |

Verify that the `upx` bin is on PATH:

```bash
upx --help
```

If `upx` isn't found after install, stop and fix PATH before rewriting anything — a rewritten
skill with no `upx` on PATH breaks for that user (see Tradeoff).

## Rewrite rule

`npx <pkg>@<version>` → `upx <pkg>@^<major>` — a caret range on the major version, not the exact
pin. That's the point: one global `upx` install then satisfies every skill's call to that CLI at
that major, instead of `npx` re-resolving+spawning per exact version every time.

**`0.x` versions are special.** Under semver a `0.x` minor bump is a breaking change, so `^0`
(= `>=0.0.0 <1.0.0`) is far too loose — it would match across incompatible `0.x` lines. A `0.x` pin
is rewritten to `upx <pkg>@^0.<minor>` instead (e.g. `pkg@0.2.3` → `upx pkg@^0.2`, matching only the
`0.2.x` line). `^<major>` applies only to `>=1.0.0`.

Left alone (never rewritten):

- **Non-semver placeholders** — `npx universal-plugin@<version>` (angle-bracket doc placeholders
  aren't real pins)
- **Dist-tags** — `npx pkg@next`, `npx pkg@latest` (not a range `upx` can match against an
  installed version; these already go straight to `npx` inside `upx` itself on a miss)
- **Already-`upx` references** — nothing to do
- **Calls with an option `upx` does not have** — `npx --prefix <dir> pkg@1.2.3` stays on `npx`,
  since `upx` would reject it. The script names the file, line and option of each. `-y` and `--yes`
  are kept. Runner options may otherwise stand before the package.
- **Any skill marked `pin-exempt: true`** in its frontmatter — its version strings are
  documentation/illustration, not real invocations. This mirrors how `plugin version` treats
  pin-exempt skills; `upgrade-plugin` is a live example.

## Choose scope

Ask the user (or infer from their request) which of the three scopes applies:

| Scope | How to invoke |
|---|---|
| **A specific skill** | Pass its path: `skills/my-skill` (dir) or `skills/my-skill/SKILL.md` |
| **A named set** | Pass multiple paths and/or a glob: `skills/a skills/b "skills/foo-*"` |
| **All skills in the project** | Pass `--all` — walks the whole project for every `SKILL.md`, skipping `node_modules`, `.git`, `dist`, `build`, `.turbo` |

## Run the rewrite

The mechanism is `scripts/rewrite-upx.mjs` in this skill directory — run it directly, don't
hand-edit files:

```bash
# One skill
node "<this skill's dir>/scripts/rewrite-upx.mjs" skills/my-skill

# A named set (paths and/or globs)
node "<this skill's dir>/scripts/rewrite-upx.mjs" skills/my-skill skills/other-skill "skills/team-*"

# Every skill in the project
node "<this skill's dir>/scripts/rewrite-upx.mjs" --all
```

Preview without writing:

```bash
node "<this skill's dir>/scripts/rewrite-upx.mjs" --all --dry-run
```

The script reports, per file, how many references it rewrote and which skills it skipped as
pin-exempt, each call it left because of an option, plus a final tally. It is **idempotent** — re-running over already-rewritten files is
a no-op (no call it can rewrite is left), so it's safe to run again after adding new skills.

## Tradeoff — say this out loud to the user

A skill rewritten to `upx` now depends on the `upx` bin being on that environment's PATH.
`npx` always ships with npm — every Node environment has it. `upx` does not — it only exists after
`npm i -g @cyberuni/upx`. So this is a deliberate opt-in for environments where
`universal-plugin` is installed globally, not a safe-by-default swap.

Mitigating factor: `upx` itself falls back to plain `npx` on a miss (no local/global install
satisfies the range) — but that fallback only fires if the `upx` bin is present to run in the
first place. If `upx` isn't on PATH at all, the shell fails to find the command before `upx`'s own
fallback logic ever gets a chance to run.

## Verify

1. Re-run the script over the same scope — it should report `0 file(s) rewritten` (idempotent).
2. Spot-check a rewritten skill: the pin should read `upx <pkg>@^<major>` (or `upx <pkg>@^0.<minor>`
   for a 0.x package), not a concrete version.
3. Confirm any pin-exempt skills (e.g. `upgrade-plugin`) were skipped, not rewritten.
4. If the project has a skill validator (`validate-skill` / `improve-skill`), run it over each
   touched skill to confirm the rewrite didn't break frontmatter or Markdown structure.

## Commit

Follow project commit discipline — one commit for this rewrite:

```text
chore(skills): adopt upx runner for <scope>
```
