#!/usr/bin/env node
// Compiled by `universal-plugin plugin build` from src/skill-scripts/rewrite-upx.ts. Edit the source, not this file.
globalThis.__SKILL_SCRIPT__ = {"package":"universal-plugin","bin":"universal-plugin","version":"0.28.0","entry":"skills/adopt-upx/scripts/rewrite-upx.mjs","commands":{}};
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
// src/pin/pin.ts
/** The words that mean "fetch and run this package". Stated once: the skill-prose reader below and
*  the argv matcher used for `mcpServers` invocations must agree on what a runner is. */
const RUNNERS = "npx|upx";
/** Characters a package specifier may carry, scope included. */
const PACKAGE_CHARS = "@a-z0-9/._-";
/** Runner options that take no value: npm's boolean configs and their short forms, as `npx` itself
*  reads them (`npm/bin/npx-cli.js`), plus `upx --local-only`. Every `--no-<name>` is one too.
*  Any other option written without `=` takes the next word as its value, which is also how `npx`
*  reads it — so an option this list does not know never has its value mistaken for the package. */
const SWITCHES = new Set([
	"a all allow-same-version allow-scripts-pending allow-scripts-pin audit bin-links browser bypass-2fa color",
	"commit-hooks dangerously-allow-all-scripts description dev diff-ignore-all-space diff-name-only",
	"diff-no-prefix diff-text dry-run engine-strict expect-results f force foreground-scripts",
	"format-package-lock fund g git-tag-version global global-style h help if-present ignore-scripts",
	"include-attestations include-staged include-workspace-root init-private install-links json l",
	"legacy-bundling legacy-peer-deps link long offline omit-lockfile-registry-resolved optional",
	"package-lock package-lock-only parseable prefer-dedupe prefer-offline prefer-online production",
	"progress provenance read-only rebuild-bundle save save-bundle save-dev save-exact save-optional",
	"save-peer save-prod shrinkwrap sign-git-commit sign-git-tag strict-allow-scripts strict-peer-deps",
	"strict-ssl timing unicode update-notifier usage v version versions workspaces workspaces-update y yes",
	"? B D E H O P S d dd ddd desc enjoy-by iwr local local-only n porcelain q quiet readonly s silent verbose ws"
].join(" ").split(" "));
/** With one of these, the words after the options are the command to run, not a package to fetch: the
*  package, when there is one, is the option's value. */
const COMMAND_OPTIONS = /* @__PURE__ */ new Set([
	"package",
	"p",
	"call",
	"c"
]);
/** The index of the package specifier among a runner's arguments: the first word that is neither an
*  option nor an option's value. Null when the arguments name no package that way. */
function specifierIndex(args) {
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (typeof arg !== "string") continue;
		if (arg === "--") return i + 1 < args.length ? i + 1 : null;
		if (!arg.startsWith("-")) return i;
		const name = arg.replace(/^-+/, "").split("=")[0];
		if (COMMAND_OPTIONS.has(name)) return null;
		if (arg.includes("=") || SWITCHES.has(name) || name.startsWith("no-")) continue;
		const next = args[i + 1];
		if (typeof next === "string" && !next.startsWith("-")) i++;
	}
	return null;
}
/** One shell word of skill prose. Quotes, `<placeholders>` and `$(…)` keep their spaces inside the
*  word, so an option's value stays one word. */
const WORD = /(?:"[^"\n]*"|'[^'\n]*'|<[^<>\n]*>|\$\([^()\n]*\)|[^\s"'`<])+/y;
const GAP = /(?:\s|\\\r?\n)+/y;
const RUNNER_IN_TEXT = new RegExp(`(${RUNNERS})(?=\\s)`, "g");
const PINNED_WORD = new RegExp(`^([${PACKAGE_CHARS}]+)@(\\S)`);
new RegExp(`^(?:${RUNNERS})$`);
new RegExp(`^[${PACKAGE_CHARS}]+$`);
function matchAt(pattern, text, at) {
	pattern.lastIndex = at;
	return pattern.exec(text)?.[0];
}
/** Every runner call in `text` that names a package. The one reader of skill prose, so that no two
*  callers can disagree on which word is the package. */
function locateRunnerCalls(text) {
	const calls = [];
	for (const match of text.matchAll(RUNNER_IN_TEXT)) {
		const words = [];
		let at = match.index + match[0].length;
		for (;;) {
			const gap = matchAt(GAP, text, at);
			const word = gap === void 0 ? void 0 : matchAt(WORD, text, at + gap.length);
			if (gap === void 0 || word === void 0) break;
			words.push({
				text: word,
				at: at + gap.length
			});
			at += gap.length + word.length;
			if (specifierIndex(words.map((w) => w.text)) !== null) break;
		}
		const index = specifierIndex(words.map((w) => w.text));
		const specifier = index === null ? void 0 : words[index];
		if (index === null || !specifier) continue;
		calls.push({
			runner: match[1],
			runnerAt: match.index,
			options: words.slice(0, index).map((w) => w.text),
			specifierAt: specifier.at,
			specifier: specifier.text
		});
	}
	return calls;
}
/** Every pinned runner call in `text`, with its position. Detection and rewriting both go through it,
*  so they cannot disagree on what a pin is. */
function locatePins(text) {
	const pins = [];
	for (const { runner, runnerAt, options, specifierAt, specifier } of locateRunnerCalls(text)) {
		const found = PINNED_WORD.exec(text.slice(specifierAt, specifierAt + specifier.length + 1));
		if (!found) continue;
		const pkg = found[1];
		const versionStart = specifierAt + pkg.length + 1;
		const current = /\S*/.exec(text.slice(versionStart))[0];
		const version = /^[^\s`'")]*/.exec(current)[0];
		pins.push({
			pkg,
			current: current.replace(/[`'")]+$/, ""),
			runner,
			runnerAt,
			options,
			versionStart,
			versionEnd: versionStart + version.length
		});
	}
	return pins;
}
// src/skill-scripts/rewrite-upx.ts
/** Folders skipped by name where there is no git ignore list to read. */
const SKIP_DIRS = /* @__PURE__ */ new Set([
	"node_modules",
	".git",
	"dist",
	"build",
	".turbo"
]);
const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---/;
const PIN_EXEMPT_PATTERN = /(^|\n)\s*pin-exempt:\s*true\s*(\n|$)/;
/** The runner options `upx` takes the same way `npx` does. A call with any other stays on `npx`. */
const UPX_OPTIONS = /* @__PURE__ */ new Set(["-y", "--yes"]);
const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
function isPinExempt(content) {
	const match = FRONTMATTER_PATTERN.exec(content);
	if (!match) return false;
	return PIN_EXEMPT_PATTERN.test(match[1]);
}
function caretRange(version) {
	const [major, minor] = version.split(".");
	return major === "0" ? `^0.${minor}` : `^${major}`;
}
function rewriteContent(content) {
	let next = content;
	let changed = 0;
	const left = [];
	for (const pin of locatePins(content).reverse()) {
		const { runner, runnerAt, options, versionStart, versionEnd } = pin;
		if (runner !== "npx" || /\w/.test(content[runnerAt - 1] ?? "")) continue;
		const version = content.slice(versionStart, versionEnd);
		if (!SEMVER_PATTERN.test(version)) continue;
		const unsupported = options.filter((option) => !UPX_OPTIONS.has(option));
		if (unsupported.length > 0) {
			const names = unsupported.filter((o) => o.startsWith("-")).map((o) => o.split("=")[0]);
			left.unshift({
				line: content.slice(0, runnerAt).split("\n").length,
				options: names
			});
			continue;
		}
		changed++;
		next = `${next.slice(0, runnerAt)}upx${next.slice(runnerAt + runner.length, versionStart)}${caretRange(version)}${next.slice(versionEnd)}`;
	}
	return {
		next,
		changed,
		left
	};
}
function git(cwd, args) {
	return spawnSync("git", args, {
		cwd,
		encoding: "utf8",
		maxBuffer: Number.POSITIVE_INFINITY
	});
}
function listGitPaths(dir) {
	const { status, stdout } = git(dir, [
		"ls-files",
		"-z",
		"--cached",
		"--others",
		"--exclude-standard"
	]);
	if (status !== 0) return void 0;
	return [...new Set(stdout.split("\0").filter(Boolean))].sort();
}
function findInRepository(root, paths) {
	const found = [];
	const nested = [];
	for (const path of paths) {
		const full = join(root, path);
		if (basename(path) === "SKILL.md") {
			if (statSync(full, { throwIfNoEntry: false })?.isFile()) found.push(full);
		} else if (existsSync(join(full, ".git")) && resolve(full) !== resolve(root)) nested.push(...findSkillFiles(full));
	}
	const skillDirs = new Set(found.map((file) => dirname(file)));
	const isInsideSkill = (file) => {
		for (let dir = dirname(dirname(file)); dir !== dirname(dir); dir = dirname(dir)) if (skillDirs.has(dir)) return true;
		return false;
	};
	return [...found.filter((file) => !isInsideSkill(file)), ...nested];
}
function readEntries(dir) {
	try {
		return readdirSync(dir, { withFileTypes: true });
	} catch {
		return [];
	}
}
function holdsSkillFile(dir) {
	return readEntries(dir).some((entry) => entry.isDirectory() ? holdsSkillFile(join(dir, entry.name)) : entry.name === "SKILL.md");
}
function walkSkillFiles(root) {
	const direct = join(root, "SKILL.md");
	if (statSync(direct, { throwIfNoEntry: false })?.isFile()) return [direct];
	const out = [];
	for (const entry of readdirSync(root, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const dir = join(root, entry.name);
		if (!SKIP_DIRS.has(entry.name)) out.push(...walkSkillFiles(dir));
		else if (holdsSkillFile(dir)) console.log(`skip (folder name, no git): ${dir}`);
	}
	return out;
}
function findSkillFiles(root) {
	const st = statSync(root, { throwIfNoEntry: false });
	if (st?.isFile()) return root.endsWith("SKILL.md") ? [root] : [];
	if (!st?.isDirectory()) return [];
	const direct = join(root, "SKILL.md");
	if (statSync(direct, { throwIfNoEntry: false })?.isFile()) return [direct];
	const paths = listGitPaths(root);
	if (!paths) return walkSkillFiles(root);
	const files = findInRepository(root, paths.filter((path) => !path.split("/").includes("node_modules")));
	if (files.length === 0 && git(root, [
		"check-ignore",
		"-q",
		"."
	]).status === 0) console.log(`skip (ignored by git): ${root}`);
	return files;
}
function expandGlob(pattern) {
	if (!pattern.includes("*")) return null;
	const segments = pattern.split("/");
	let bases = ["."];
	for (const seg of segments) {
		if (!seg.includes("*")) {
			bases = bases.map((b) => join(b, seg));
			continue;
		}
		const re = new RegExp("^" + seg.split("*").map(escapeRegExp).join(".*") + "$");
		const next = [];
		for (const b of bases) {
			if (!statSync(b, { throwIfNoEntry: false })?.isDirectory()) continue;
			for (const entry of readdirSync(b)) if (re.test(entry)) next.push(join(b, entry));
		}
		bases = next;
	}
	return bases;
}
function escapeRegExp(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function resolveTargets(args) {
	const all = args.includes("--all");
	const dryRun = args.includes("--dry-run");
	const positional = args.filter((a) => a !== "--all" && a !== "--dry-run");
	if (all) return {
		files: findSkillFiles("."),
		dryRun
	};
	const files = [];
	for (const arg of positional) {
		const globbed = expandGlob(arg);
		if (globbed) for (const g of globbed) files.push(...findSkillFiles(g));
		else files.push(...findSkillFiles(arg));
	}
	return {
		files: [...new Set(files)],
		dryRun
	};
}
function main() {
	const args = process.argv.slice(2);
	if (args.length === 0) {
		console.error("usage: rewrite-upx.mjs (--all | <path-or-glob>...) [--dry-run]");
		process.exit(1);
	}
	const { files, dryRun } = resolveTargets(args);
	if (files.length === 0) {
		console.error("no SKILL.md files matched — nothing to do");
		process.exit(0);
	}
	let touched = 0;
	let skippedExempt = 0;
	let leftCalls = 0;
	for (const file of files) {
		const abs = resolve(file);
		const content = readFileSync(abs, "utf8");
		if (isPinExempt(content)) {
			skippedExempt++;
			console.log(`skip (pin-exempt): ${file}`);
			continue;
		}
		const { next, changed, left } = rewriteContent(content);
		for (const { line, options } of left) console.log(`left (upx has no ${options.join(", ")}): ${file}:${line}`);
		leftCalls += left.length;
		if (changed === 0) continue;
		touched++;
		console.log(`${dryRun ? "[dry-run] " : ""}rewrite (${changed}): ${file}`);
		if (!dryRun) writeFileSync(abs, next, "utf8");
	}
	const leftNote = leftCalls > 0 ? `, ${leftCalls} call(s) left` : "";
	console.log(`\n${touched} file(s) rewritten, ${skippedExempt} skipped (pin-exempt), ${files.length} scanned${leftNote}.`);
}
main();
export {};
