@frozen
Feature: plugin build — derive per-vendor manifests

  Background:
    Given a project root with a canonical "plugin.json"

  # ── Derive vendor manifests ──

  Scenario: builds all declared harnesses
    Given the manifest declares harnesses for "claude-code" and "cursor"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" is written
    And ".cursor-plugin/plugin.json" is written
    And the exit code is 0

  Scenario: the vendors list selects the build targets when present
    Given the manifest declares harnesses for "claude-code", "cursor", and "codex"
    And the extensions vendors list is "claude-code" and "cursor"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" is written
    And ".cursor-plugin/plugin.json" is written
    And ".codex-plugin/plugin.json" is NOT written
    And the exit code is 0

  Scenario: build falls back to all harnesses keys when no vendors list is present
    Given the manifest declares harnesses for "claude-code" and "cursor"
    And the manifest has no extensions vendors list
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" is written
    And ".cursor-plugin/plugin.json" is written
    And the exit code is 0

  # Copilot CLI checks .plugin/plugin.json -> plugin.json -> .github/plugin/plugin.json ->
  # .claude-plugin/plugin.json and takes the first match, so root shadows the lower two. Copilot CLI
  # reads Open Plugin Spec v1 manifests as of v1.0.74, so the canonical manifest serves it directly.
  # Its components are a separate question — see the spec-mode namespace section (ADR-0015).
  Scenario: copilot-cli derives no manifest — the canonical root manifest serves it
    Given the manifest declares harnesses for "copilot-cli"
    And the extensions namespace declares only skills "./skills/"
    When I run "universal-plugin plugin build"
    Then no ".github/plugin/plugin.json" is written
    And the canonical "plugin.json" is left unchanged
    And "copilot-cli" is reported with status "canonical"
    And the exit code is 0

  Scenario: a copilot-cli harness override warns that it cannot be delivered
    Given the manifest declares harnesses for "copilot-cli" with category "dev"
    When I run "universal-plugin plugin build"
    Then a warning names "harnesses.copilot-cli" and the undelivered field "category"
    And the exit code is 0

  Scenario: harness-specific fields are merged into output
    Given the manifest has name "my-plugin" and skills "./skills/"
    And harnesses.claude-code has displayName "My Plugin"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" contains name "my-plugin"
    And ".claude-plugin/plugin.json" contains skills "./skills/"
    And ".claude-plugin/plugin.json" contains displayName "My Plugin"

  Scenario: the canonical wrapper and orchestration keys are stripped from output
    Given the manifest has a $schema field
    And the extensions namespace carries "vendors", "packagePath", and "harnesses"
    When I run "universal-plugin plugin build"
    Then the output file does not contain "$schema"
    And the output file does not contain "extensions"
    And the output file does not contain "harnesses"
    And the output file does not contain "vendors"
    And the output file does not contain "packagePath"

  # ── Component support per vendor (issue #132) ──

  Scenario: a component the vendor has none of is left out of its manifest, with a warning
    Given the manifest has version "1.0.0" and description "d"
    And the extensions namespace declares agents "./agents/" and apps "./.app.json"
    And harnesses.codex is declared
    When I run "universal-plugin plugin build"
    Then ".codex-plugin/plugin.json" does not contain "agents"
    And ".codex-plugin/plugin.json" contains apps "./.app.json"
    And a warning reads 'codex has no "agents" component — the path is left out of .codex-plugin/plugin.json'

  Scenario: the path still reaches the vendors that read the component
    Given the extensions namespace declares agents "./agents/"
    And harnesses.claude-code, harnesses.cursor, and harnesses.codex are declared
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" contains agents "./agents/"
    And ".cursor-plugin/plugin.json" contains agents "./agents/"
    And ".codex-plugin/plugin.json" does not contain "agents"

  Scenario: codex keeps commands, which its runtime reads
    Given the extensions namespace declares commands "./commands/"
    And harnesses.codex is declared
    When I run "universal-plugin plugin build"
    Then ".codex-plugin/plugin.json" contains commands "./commands/"
    And no warning names "commands"

  Scenario: each vendor drops only the components it lacks
    Given the extensions namespace declares rules "./rules/", lspServers "./lsp.json", and outputStyles "./output-styles/"
    And harnesses.claude-code and harnesses.cursor are declared
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" does not contain "rules"
    And ".claude-plugin/plugin.json" contains lspServers "./lsp.json"
    And ".cursor-plugin/plugin.json" contains rules "./rules/"
    And ".cursor-plugin/plugin.json" does not contain "lspServers" or "outputStyles"

  Scenario: a harness override still sets a component the vendor's table leaves out
    Given harnesses.codex has agents "./agents/"
    When I run "universal-plugin plugin build"
    Then ".codex-plugin/plugin.json" contains agents "./agents/"
    And no warning names "agents"

  # ── Shared metadata forms per vendor (issue #260) ──
  #
  # The spec allows forms some runtimes refuse. A derived manifest gets the form its runtime accepts;
  # a canonical manifest a runtime reads itself can only be warned about.

  Scenario: an object repository is written as its url into every derived manifest
    Given the manifest has repository { "type": "git", "url": "https://github.com/a/b" }
    And harnesses.claude-code, harnesses.cursor, and harnesses.codex are declared
    When I run "universal-plugin plugin build --verbose"
    Then ".claude-plugin/plugin.json", ".cursor-plugin/plugin.json", and ".codex-plugin/plugin.json" contain repository "https://github.com/a/b"
    And the canonical "plugin.json" keeps the repository object
    And the verbose output says the repository object is written as its url string

  Scenario: codex reading a canonical object repository is warned about
    Given the manifest has the Agent Plugins $schema and repository { "type": "git", "url": "https://github.com/a/b" }
    And harnesses.codex is declared
    When I run "universal-plugin plugin build"
    Then a warning names "codex" and "repository" and says to write repository as the URL string in plugin.json
    And the exit code is 0

  Scenario: an author without a name is left out of the claude-code and cursor manifests, with a warning
    Given the manifest has author { "email": "a@b.c" }
    And harnesses.claude-code is declared
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" does not contain "author"
    And a warning names "claude-code" and "author.name"

  # ── Component path resolution (the extension's pathValue contract) ──
  #
  # `skills`, like every pathValue-typed field in extensions["org.cyberuni.universal-plugin"], is a
  # single "./" path string, an array of those strings, or a { "paths": [...] } object. Build reads
  # the skills it declares in order to derive each vendor's skill artifacts, so a form the build does
  # not resolve is a plugin whose skills are silently left underived.

  Scenario: a skills path string is resolved
    Given the manifest declares harnesses for "claude-code"
    And the extensions namespace declares skills as the string "./my-skills/"
    And "./my-skills/alpha/SKILL.md" declares invocation-policy "user"
    When I run "universal-plugin plugin build"
    Then "./my-skills/alpha/SKILL.md" carries "disable-model-invocation: true"
    And the exit code is 0

  Scenario: a skills path array is resolved across every declared directory
    Given the manifest declares harnesses for "claude-code"
    And the extensions namespace declares skills as the array "./a-skills/" and "./b-skills/"
    And "./a-skills/alpha/SKILL.md" declares invocation-policy "user"
    And "./b-skills/beta/SKILL.md" declares invocation-policy "user"
    When I run "universal-plugin plugin build"
    Then "./a-skills/alpha/SKILL.md" carries "disable-model-invocation: true"
    And "./b-skills/beta/SKILL.md" carries "disable-model-invocation: true"
    And the exit code is 0

  Scenario: a skills paths object is resolved across every declared directory
    Given the manifest declares harnesses for "claude-code"
    And the extensions namespace declares skills as a paths object listing "./a-skills/" and "./b-skills/"
    And "./a-skills/alpha/SKILL.md" declares invocation-policy "user"
    And "./b-skills/beta/SKILL.md" declares invocation-policy "user"
    When I run "universal-plugin plugin build"
    Then "./a-skills/alpha/SKILL.md" carries "disable-model-invocation: true"
    And "./b-skills/beta/SKILL.md" carries "disable-model-invocation: true"
    And the exit code is 0

  Scenario: a declared skills path is never silently replaced by the default directory
    Given the manifest declares harnesses for "claude-code"
    And the extensions namespace declares skills as the array "./a-skills/"
    And "./a-skills/alpha/SKILL.md" declares invocation-policy "user"
    And "./skills/ignored/SKILL.md" declares invocation-policy "user"
    When I run "universal-plugin plugin build"
    Then "./a-skills/alpha/SKILL.md" carries "disable-model-invocation: true"
    And "./skills/ignored/SKILL.md" does NOT carry "disable-model-invocation: true"
    And the exit code is 0

  Scenario: skills fall back to "./skills/" only when the namespace declares none
    Given the manifest declares harnesses for "claude-code"
    And the extensions namespace declares no skills path
    And "./skills/alpha/SKILL.md" declares invocation-policy "user"
    When I run "universal-plugin plugin build"
    Then "./skills/alpha/SKILL.md" carries "disable-model-invocation: true"
    And the exit code is 0

  Scenario: a declared skills directory that does not exist is warned about, not skipped in silence
    Given the manifest declares harnesses for "claude-code"
    And the extensions namespace declares skills as the array "./a-skills/" and "./missing/"
    And "./a-skills/alpha/SKILL.md" declares invocation-policy "user"
    And "./missing/" does not exist
    When I run "universal-plugin plugin build"
    Then a warning names the skills path "./missing/"
    And "./a-skills/alpha/SKILL.md" carries "disable-model-invocation: true"
    And the exit code is 0

  Scenario: a skills declaration in none of the three forms is warned about and reads nothing
    Given the manifest declares harnesses for "claude-code"
    And the extensions namespace declares skills as the number 7
    And "./skills/alpha/SKILL.md" declares invocation-policy "user"
    When I run "universal-plugin plugin build"
    Then a warning says the skills declaration is not a path, a path list, or a paths object
    And "./skills/alpha/SKILL.md" does NOT carry "disable-model-invocation: true"
    And the exit code is 0

  Scenario: an absent default skills directory is not warned about
    Given the manifest declares harnesses for "claude-code"
    And the extensions namespace declares no skills path
    And "./skills/" does not exist
    When I run "universal-plugin plugin build"
    Then no warning names a skills path
    And the exit code is 0

  # ── Hook translation (ADR-0011) ──

  # Claude Code and Codex read PascalCase and the canonical matcher-group shape; Cursor reads
  # camelCase and a flat handler list; Copilot CLI accepts PascalCase as its Claude-compatible
  # payload format. Handler support: Claude Code all four canonical types, Codex command only,
  # Cursor command and prompt, Copilot CLI command, http, and prompt.
  # (.research/hook-event-survey/conclusion.md, re-verified August 2026)
  Scenario: claude-code keeps the canonical hooks file when nothing needs translating
    Given the manifest declares hooks "./hooks/hooks.json" with a "SessionStart" command handler
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then no hooks file is derived for "claude-code"
    And ".claude-plugin/plugin.json" contains hooks "./hooks/hooks.json"
    And the exit code is 0

  Scenario: cursor gets a derived hooks file with camelCase event names
    Given the manifest declares hooks "./hooks/hooks.json" with a "SessionStart" command handler
    And the manifest declares harnesses for "cursor"
    When I run "universal-plugin plugin build"
    Then ".cursor-plugin/hooks.json" is written
    And it contains the event name "sessionStart"
    And it does not contain the event name "SessionStart"
    And ".cursor-plugin/plugin.json" contains hooks "./.cursor-plugin/hooks.json"
    And the authored "hooks/hooks.json" is left unchanged

  Scenario: a cursor hooks file carries the schema version and flattens matcher groups
    Given the authored hooks declare one matcher group with matcher "Write" and two command handlers
    And the manifest declares harnesses for "cursor"
    When I run "universal-plugin plugin build"
    Then ".cursor-plugin/hooks.json" contains "version" 1
    And the event holds two flat handler entries
    And each entry carries the matcher "Write"

  Scenario: codex drops a handler type it cannot run, and warns
    Given the authored hooks declare one command handler and one prompt handler on "SessionStart"
    And the manifest declares harnesses for "codex"
    When I run "universal-plugin plugin build"
    Then a warning names "codex", "SessionStart", and the dropped type "prompt"
    And ".codex-plugin/hooks.json" holds only the command handler
    And the exit code is 0

  Scenario: cursor drops an http handler, and warns
    Given the authored hooks declare one http handler on "SessionStart"
    And the manifest declares harnesses for "cursor"
    When I run "universal-plugin plugin build"
    Then a warning names "cursor", "SessionStart", and the dropped type "http"
    And the exit code is 0

  # Copilot CLI now has a derived hooks file of its own at the spec-mode path (ADR-0015 revises
  # ADR-0011 §3), so a handler it cannot run is dropped from that file rather than left in place.
  Scenario: copilot-cli drops an unsupported handler from its derived namespace file
    Given the authored hooks declare one agent handler on "SessionStart" and one command handler on "Stop"
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then a warning names "copilot-cli", "SessionStart", and the dropped type "agent"
    And "com.github.copilot/hooks/hooks.json" does not contain "SessionStart"
    And "com.github.copilot/hooks/hooks.json" contains "Stop"
    And the canonical "plugin.json" is left unchanged
    And the exit code is 0

  Scenario: an event left with no runnable handler is omitted from the derived file
    Given the authored hooks declare a prompt handler on "SessionStart" and a command handler on "Stop"
    And the manifest declares harnesses for "codex"
    When I run "universal-plugin plugin build"
    Then ".codex-plugin/hooks.json" does not contain "SessionStart"
    And ".codex-plugin/hooks.json" contains "Stop"

  Scenario: a hooks file with nothing left is not written and the hooks field is omitted
    Given the authored hooks declare only an http handler on "SessionStart"
    And the manifest declares harnesses for "codex"
    When I run "universal-plugin plugin build"
    Then no hooks file is derived for "codex"
    And ".codex-plugin/plugin.json" has no "hooks" field
    And the exit code is 0

  Scenario: inline hooks in the manifest are translated too
    Given the manifest declares hooks inline with a "SessionStart" command handler
    And the manifest declares harnesses for "cursor"
    When I run "universal-plugin plugin build"
    Then ".cursor-plugin/hooks.json" is written
    And ".cursor-plugin/plugin.json" contains hooks "./.cursor-plugin/hooks.json"

  Scenario: --dry-run derives no hooks file
    Given the manifest declares hooks "./hooks/hooks.json" with a "SessionStart" command handler
    And the manifest declares harnesses for "cursor"
    When I run "universal-plugin plugin build --dry-run"
    Then ".cursor-plugin/hooks.json" is NOT written
    And the exit code is 0

  # ── MCP invocation: copied as authored (issue #56, amended by #179) ──
  #
  # Build derives and never decides a version. An mcpServers entry marked pinToPluginVersion is
  # copied exactly as authored; `plugin version` stamps the version into the authored entry (see
  # plugin/version/). The only thing build does to a marked entry is strip the marker, which is a
  # directive no vendor's schema knows.

  Scenario: a marked mcpServers entry is copied as authored
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers inline with entry "srv" running "npx" with args "-y", "cyber-asana@0.9.0", "mcp"
    And the "srv" entry sets "pinToPluginVersion" true
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" mcpServers entry "srv" has args "-y", "cyber-asana@0.9.0", "mcp"
    And stderr is empty
    And the exit code is 0

  Scenario: a marked entry with no version in its args is not stamped by build
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers inline with entry "srv" running "npx" with args "-y", "cyber-asana", "mcp"
    And the "srv" entry sets "pinToPluginVersion" true
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" mcpServers entry "srv" has args "-y", "cyber-asana", "mcp"
    And the exit code is 0

  Scenario: the marker is stripped from the derived manifest
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers inline with entry "srv" running "npx" with args "-y", "cyber-asana@0.9.0", "mcp"
    And the "srv" entry sets "pinToPluginVersion" true
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" does not contain "pinToPluginVersion"
    And the canonical "plugin.json" is left unchanged

  Scenario: an unmarked entry is left alone
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers inline with entry "srv" running "npx" with args "-y", "cyber-asana", "mcp"
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" mcpServers entry "srv" has args "-y", "cyber-asana", "mcp"
    And the exit code is 0

  Scenario: a marked entry that build cannot or will not pin raises no warning
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers inline with entry "srv" running "node" with args "./server.js"
    And the "srv" entry sets "pinToPluginVersion" true
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" mcpServers entry "srv" has args "./server.js"
    And stderr is empty
    And the exit code is 0

  # Delivery follows the hooks rule: derive a file only for a vendor whose form differs from the
  # canonical one, and never rewrite what the author wrote.
  Scenario: a path declaration with a marked entry gets a derived mcp file and is repointed
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers "./mcp.json"
    And the authored "mcp.json" declares entry "srv" running "npx" with args "-y", "cyber-asana@0.9.0", "mcp" and the marker
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/mcp.json" is written
    And ".claude-plugin/mcp.json" entry "srv" has args "-y", "cyber-asana@0.9.0", "mcp"
    And ".claude-plugin/mcp.json" does not contain "pinToPluginVersion"
    And ".claude-plugin/plugin.json" contains mcpServers "./.claude-plugin/mcp.json"
    And the authored "mcp.json" is left unchanged

  Scenario: a path declaration with nothing marked derives no mcp file and keeps pointing at the authored one
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers "./mcp.json"
    And the authored "mcp.json" declares entry "srv" running "npx" with args "-y", "cyber-asana", "mcp"
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then no mcp file is derived for "claude-code"
    And ".claude-plugin/plugin.json" contains mcpServers "./mcp.json"

  Scenario: --dry-run derives no mcp file
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers "./mcp.json"
    And the authored "mcp.json" declares entry "srv" running "npx" with args "-y", "cyber-asana@0.9.0", "mcp" and the marker
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build --dry-run"
    Then ".claude-plugin/mcp.json" is NOT written
    And the exit code is 0

  # Copilot CLI reads the canonical manifest and its mcp file directly. The authored source now
  # carries the pin (stamped by `plugin version`), so copilot-cli gets it with nothing to warn about.
  Scenario: copilot-cli raises no warning for a marked entry
    Given the manifest version is "0.10.0"
    And the manifest declares mcpServers inline with entry "srv" running "npx" with args "-y", "cyber-asana@0.9.0", "mcp"
    And the "srv" entry sets "pinToPluginVersion" true
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then stderr does not contain "pinToPluginVersion"
    And the canonical "plugin.json" is left unchanged
    And the exit code is 0

  # ── The Copilot spec-mode namespace (ADR-0015) ──

  # Declaring the canonical $schema puts a plugin in Copilot CLI's spec mode, which reads agents,
  # commands, rules, hooks/hooks.json and lsp.json only under com.github.copilot/ and no longer from
  # the plugin root. Verified against @github/copilot-linux-x64 1.0.83; the move landed in 1.0.80-0.

  Scenario: declared agents, commands, and rules are copied under the namespace
    Given the manifest declares agents "./agents/", commands "./commands/", and rules "./rules/"
    And "agents/reviewer.agent.md", "commands/ship.md", and "rules/style.md" exist
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/agents/reviewer.agent.md" is written
    And "com.github.copilot/commands/ship.md" is written
    And "com.github.copilot/rules/style.md" is written
    And each copied file matches the authored file byte for byte
    And the exit code is 0

  # Copilot CLI reads agents/ as .agent.md files, while the canonical agents/ is the Claude Code
  # shaped *.md — a copy under the authored name would land a file the runtime ignores.
  Scenario: a copied agent is renamed to the .agent.md convention
    Given the manifest declares agents "./agents/"
    And "agents/reviewer.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/agents/reviewer.agent.md" is written
    And "com.github.copilot/agents/reviewer.md" is NOT written
    And the exit code is 0

  Scenario: an agent already named .agent.md keeps its name
    Given the manifest declares agents "./agents/"
    And "agents/reviewer.agent.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/agents/reviewer.agent.md" is written
    And "com.github.copilot/agents/reviewer.agent.agent.md" is NOT written
    And the exit code is 0

  Scenario: a component path array is resolved across every declared directory
    Given the extensions namespace declares agents as the array "./agents/" and "./more-agents/"
    And "agents/a.agent.md" and "more-agents/b.agent.md" exist
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/agents/a.agent.md" is written
    And "com.github.copilot/agents/b.agent.md" is written
    And the exit code is 0

  Scenario: a component paths object is resolved across every declared directory
    Given the extensions namespace declares agents as a paths object listing "./agents/" and "./more-agents/"
    And "agents/a.agent.md" and "more-agents/b.agent.md" exist
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/agents/a.agent.md" is written
    And "com.github.copilot/agents/b.agent.md" is written
    And the exit code is 0

  Scenario: a commands-only plugin is reported as built
    Given the manifest declares commands "./commands/"
    And "commands/ship.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "copilot-cli" is reported with status "built"
    And the exit code is 0

  Scenario: a rules-only plugin is reported as built
    Given the manifest declares rules "./rules/"
    And "rules/style.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "copilot-cli" is reported with status "built"
    And the exit code is 0

  Scenario: the schema default is read when the field is absent
    Given the extensions namespace declares no agents path
    And "agents/reviewer.agent.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/agents/reviewer.agent.md" is written
    And the exit code is 0

  # A declared path that did not resolve is a loss the author can fix; an unused default is not.
  Scenario: a declared component directory that does not exist is warned about
    Given the manifest declares agents "./agents/"
    And no "agents/" directory exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then a warning names "agents" and the path "./agents/"
    And "copilot-cli" is reported with status "canonical"
    And the exit code is 0

  Scenario: an absent default directory is not warned about
    Given the extensions namespace declares only skills "./skills/"
    And no "agents/", "commands/", or "rules/" directory exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then no warning names "agents"
    And "copilot-cli" is reported with status "canonical"
    And the exit code is 0

  Scenario: a component declaration in none of the three forms warns and copies nothing
    Given the manifest declares agents as the number 7
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then a warning names "agents"
    And "com.github.copilot/agents/" is NOT written
    And "copilot-cli" is reported with status "canonical"
    And the exit code is 0

  # The aggregate suffix reports the vendors root plugin.json serves whole. It is reachable only
  # while some vendor is canonical, which is now conditional rather than copilot-cli's fixed result.
  Scenario: the aggregate names the vendors the canonical manifest serves
    Given the extensions namespace declares only skills "./skills/"
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then stdout contains "served by plugin.json 1"
    And the exit code is 0

  # The suffix is conditional on a vendor being canonical, and copilot-cli is no longer canonical
  # unconditionally — a build that still assumed it was would report a vendor it did not serve.
  Scenario: the aggregate omits the suffix when copilot-cli derives its components
    Given the manifest declares agents "./agents/"
    And "agents/reviewer.agent.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then stdout contains "built 1"
    And stdout does not contain "served by plugin.json"
    And the exit code is 0

  Scenario: the vendor is reported as built at the namespace directory
    Given the manifest declares agents "./agents/"
    And "agents/reviewer.agent.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "copilot-cli" is reported with status "built"
    And "copilot-cli" is reported with path "com.github.copilot/"
    And the canonical "plugin.json" is left unchanged
    And the exit code is 0

  # Every derived kind flips the status, not just the copied ones — hooks are translated rather than
  # copied, and a plugin whose only Copilot content is a hook still has a tree the runtime reads.
  Scenario: hooks are translated to the fixed spec-mode path
    Given the authored hooks declare one command handler on "SessionStart"
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/hooks/hooks.json" is written
    And "com.github.copilot/hooks/hooks.json" contains "SessionStart"
    And "copilot-cli" is reported with status "built"
    And the exit code is 0

  # A declared lsp path is copied verbatim: the file's top-level shape is the authored one, and the
  # runtime does not document it, so the build carries the file rather than composing one.
  Scenario: a declared lspServers path is copied to the namespace lsp.json
    Given the manifest declares lspServers "./.lsp.json"
    And the authored ".lsp.json" declares entry "tf"
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/lsp.json" is written
    And "com.github.copilot/lsp.json" matches the authored ".lsp.json" byte for byte
    And "copilot-cli" is reported with status "built"
    And the exit code is 0

  Scenario: an lspServers paths object is resolved to the namespace lsp.json
    Given the extensions namespace declares lspServers as a paths object listing "./.lsp.json"
    And the authored ".lsp.json" declares entry "tf"
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/lsp.json" is written
    And "copilot-cli" is reported with status "built"
    And the exit code is 0

  Scenario: an inline lspServers map warns rather than guessing the file shape
    Given the manifest declares lspServers inline with entry "tf"
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then a warning names "copilot-cli" and "lspServers"
    And "com.github.copilot/lsp.json" is NOT written
    And "copilot-cli" is reported with status "canonical"
    And the exit code is 0

  # skills/ and mcp.json are read from the plugin root in spec mode, so copying them would ship a
  # second copy nothing reads.
  Scenario: skills and mcp.json are not copied into the namespace
    Given the manifest declares skills "./skills/", mcpServers "./mcp.json", and agents "./agents/"
    And a skill "reviewer" exists under "skills/"
    And "agents/reviewer.agent.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/agents/reviewer.agent.md" is written
    And "com.github.copilot/skills/" is NOT written
    And "com.github.copilot/mcp.json" is NOT written
    And the exit code is 0

  # The status names what the build derived, never what the directory happens to hold — extensions
  # are authored there, so their presence alone is not a derivation.
  Scenario: an authored extensions directory is passed through untouched
    Given "com.github.copilot/extensions/canvas/extension.json" is authored
    And the extensions namespace declares only skills "./skills/"
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build"
    Then "com.github.copilot/extensions/canvas/extension.json" is left unchanged
    And "copilot-cli" is reported with status "canonical"
    And the exit code is 0

  Scenario: --clean replaces the derived tree but leaves authored extensions
    Given the manifest declares agents "./agents/"
    And "agents/reviewer.agent.md" exists
    And a stale "com.github.copilot/agents/removed.agent.md" exists
    And "com.github.copilot/extensions/canvas/extension.json" is authored
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build --clean"
    Then "com.github.copilot/agents/removed.agent.md" is NOT written
    And "com.github.copilot/agents/reviewer.agent.md" is written
    And "com.github.copilot/extensions/canvas/extension.json" is left unchanged
    And the exit code is 0

  Scenario: --dry-run derives no namespace files
    Given the manifest declares agents "./agents/"
    And "agents/reviewer.agent.md" exists
    And the manifest declares harnesses for "copilot-cli"
    When I run "universal-plugin plugin build --dry-run"
    Then "com.github.copilot/agents/reviewer.agent.md" is NOT written
    And "copilot-cli" is reported with status "built"
    And the exit code is 0

  # ── Vendor filtering ──

  Scenario: --vendor filters to a single vendor
    Given the manifest declares harnesses for "claude-code" and "cursor"
    When I run "universal-plugin plugin build --vendor claude-code"
    Then ".claude-plugin/plugin.json" is written
    And ".cursor-plugin/plugin.json" is NOT written
    And the exit code is 0

  Scenario: --vendor not among the targets fails
    Given the manifest declares harnesses for "claude-code" only
    When I run "universal-plugin plugin build --vendor cursor"
    Then the exit code is 1
    And stderr contains "not declared in harnesses"

  # ── Warnings, not errors ──

  Scenario: no targets declared is a definitive empty state
    Given the manifest has no harnesses and no vendors list
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And no output files are written
    And stdout is TOON with zero built rows and the aggregate "built 0"
    And stderr contains "nothing to build"

  Scenario: the definitive empty state names doctor as the next step
    Given the manifest has no harnesses and no vendors list
    And the project root carries no pre-0.6 layout signal
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And stderr names "/universal-plugin:doctor"

  Scenario: unknown vendor in harnesses is warned and skipped
    Given harnesses contains an unknown vendor key "acme"
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And stdout or stderr contains "Unknown vendor"
    And no output file is written for "acme"

  # ── Eager validation ──

  Scenario: missing plugin.json fails
    Given the project root has no canonical "plugin.json"
    When I run "universal-plugin plugin build"
    Then the exit code is 1
    And stderr contains "No plugin.json found"

  Scenario: codex vendor requires description and version
    Given the manifest declares harnesses for "codex"
    And the manifest has no description or version
    When I run "universal-plugin plugin build"
    Then the exit code is 1
    And stderr contains "description is required when targeting codex"
    And stderr contains "version is required when targeting codex"

  # ── A declaration this CLI no longer reads ──

  Scenario: a pre-0.6 vendorExtensions block that derives nothing fails loud
    Given the root manifest carries a top-level "vendorExtensions" block
    And the manifest declares no harnesses and no vendors list
    When I run "universal-plugin plugin build"
    Then the exit code is 1
    And stderr contains "vendorExtensions"
    And stderr names "/universal-plugin:doctor"
    And no output files are written

  Scenario: a shadowing .plugin/plugin.json that derives nothing fails loud
    Given the project root also carries ".plugin/plugin.json"
    And the manifest declares no harnesses and no vendors list
    When I run "universal-plugin plugin build"
    Then the exit code is 1
    And stderr contains ".plugin/plugin.json"
    And stderr names "/universal-plugin:doctor"
    And no output files are written

  Scenario: a pre-0.6 signal beside harnesses that still derive is not a build failure
    Given the project root also carries ".plugin/plugin.json"
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" is written
    And the exit code is 0

  # ── Write-control flags ──

  Scenario: --dry-run skips file writes
    Given the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build --dry-run"
    Then the exit code is 0
    And ".claude-plugin/plugin.json" is NOT written

  Scenario: --dry-run reports derived content unchanged whatever the mtimes
    Given the manifest declares harnesses for "claude-code" and ".claude-plugin/plugin.json" was built from it
    And "plugin.json" is newer than ".claude-plugin/plugin.json" by modification time only
    When I run "universal-plugin plugin build --dry-run --format json"
    Then the result's built row for "claude-code" has content "unchanged"

  Scenario: --dry-run reports derived content behind plugin.json as stale
    Given ".claude-plugin/plugin.json" was built and "plugin.json" has changed since
    And ".claude-plugin/plugin.json" is newer than "plugin.json" by modification time
    When I run "universal-plugin plugin build --dry-run --format json"
    Then the result's built row for "claude-code" has content "stale"
    And ".claude-plugin/plugin.json" is unchanged

  Scenario: --dry-run reports derived content missing before the first build
    Given the manifest declares harnesses for "claude-code" and no build has run
    When I run "universal-plugin plugin build --dry-run --format json"
    Then the result's built row for "claude-code" has content "missing"

  Scenario: --check passes when every derived file is current
    Given ".claude-plugin/plugin.json" was built and nothing has changed since
    When I run "universal-plugin plugin build --check"
    Then the exit code is 0

  Scenario: --check fails naming a vendor manifest behind plugin.json
    Given ".claude-plugin/plugin.json" was built and "plugin.json" has changed since
    When I run "universal-plugin plugin build --check"
    Then the exit code is 1
    And stderr contains ".claude-plugin/plugin.json (stale)"
    And stderr says to run "universal-plugin plugin build" and commit the result
    And ".claude-plugin/plugin.json" is unchanged

  Scenario: --check fails naming a vendor manifest that is missing
    Given the manifest declares harnesses for "claude-code" and no build has run
    When I run "universal-plugin plugin build --check"
    Then the exit code is 1
    And stderr contains ".claude-plugin/plugin.json (missing)"
    And ".claude-plugin/plugin.json" is NOT written

  Scenario: --check fails naming a catalog the refresh would rewrite
    Given the build is current and the repository's ".claude-plugin/marketplace.json" lists this plugin at an older version
    When I run "universal-plugin plugin build --check"
    Then the exit code is 1
    And stderr contains ".claude-plugin/marketplace.json (stale)"
    And ".claude-plugin/marketplace.json" is unchanged

  Scenario: --clean removes existing output before writing
    Given ".claude-plugin/plugin.json" already exists from a previous build
    When I run "universal-plugin plugin build --clean"
    Then ".claude-plugin/plugin.json" is removed and rewritten
    And the exit code is 0

  # ── Output format ──

  Scenario: a rebuilt vendor manifest keeps the format already on disk
    Given ".claude-plugin/plugin.json" exists from a previous build, indented with two spaces, with a "keywords" array on one line and no trailing newline
    And the canonical manifest is tab-indented and its "version" has moved
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" differs from before only in its "version" line

  Scenario: a new vendor manifest takes the .editorconfig indentation
    Given an ".editorconfig" at the root sets "indent_style = space" and "indent_size = 4" for "*.json"
    And the canonical manifest is written on a single line
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" is indented with four spaces and ends in a newline

  Scenario: a derived manifest is written in the documented field order
    Given the manifest declares, in this order, keywords, extensions, license, description, version, and name
    And the extensions namespace declares dependencies and skills
    And harnesses.claude-code sets "zeta", "userConfig", "displayName", and "alpha"
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" has its top-level fields in the order name, displayName, version, description, license, keywords, skills, dependencies, userConfig, alpha, zeta

  Scenario: building twice writes identical vendor manifests
    Given the manifest declares harnesses for "claude-code" with fields "b" and "a"
    And "universal-plugin plugin build" has run
    When I run "universal-plugin plugin build" again
    Then ".claude-plugin/plugin.json" is byte-identical to the first build's
    And "universal-plugin plugin build --check" exits 0

  # ── AXI output contract ──

  Scenario: a successful build prints a TOON result with per-vendor status and aggregate
    Given the manifest declares harnesses for "claude-code" and "cursor"
    When I run "universal-plugin plugin build"
    Then stdout is TOON with one row per vendor carrying "vendor", "path", "status"
    And each row's "status" is "built", "skipped", or "failed"
    And stdout contains the aggregate summary "built 2, skipped 0, failed 0"
    And the exit code is 0

  Scenario: --format json returns a structured build result
    Given the manifest declares harnesses for "claude-code" and "cursor"
    When I run "universal-plugin plugin build --format json"
    Then stdout is JSON with a "built" array
    And stdout contains the summary counts "built", "skipped", "failed"
    And the exit code is 0

  Scenario: --format toon names the default explicitly
    Given the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build --format toon"
    Then stdout is TOON with one row per vendor
    And the exit code is 0

  Scenario: a successful build ends with a next-step suggestion
    Given the manifest declares harnesses for "claude-code"
    And the repository carries no marketplace catalog
    When I run "universal-plugin plugin build"
    Then the last stderr line names "/universal-plugin:doctor"
    And stderr does not contain "plugin validate"

  Scenario: a build that refreshed a catalog names marketplace validate as the next step
    Given the project root is a workspace package inside a repository that carries ".claude-plugin/marketplace.json"
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build" from the workspace package
    Then the last stderr line is "→ universal-plugin marketplace validate --root ../.."
    And running that command from the workspace package does not fail with "unknown command"

  Scenario: build never prompts interactively
    Given the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then no interactive prompts are shown
    And the exit code is 0

  Scenario: an unknown flag fails loud
    Given the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build --frobnicate"
    Then the exit code is 1
    And stderr contains "--frobnicate"

  # ── Refresh the repository-local catalogs (ADR-0010 §3) ──

  Scenario: the entry for this plugin is re-derived in an existing repository catalog
    Given the project root is inside a repository that carries ".agents/plugins/marketplace.json"
    And that catalog lists this plugin with an older version and another plugin
    And the manifest declares harnesses for "codex"
    When I run "universal-plugin plugin build"
    Then the catalog entry for this plugin carries the canonical manifest version
    And the other plugin's entry and the catalog's own fields are unchanged
    And the exit code is 0

  Scenario: a refresh keeps an entry's npm source
    Given the project root is inside a repository that carries ".claude-plugin/marketplace.json"
    And that catalog lists this plugin with an npm source and an older version
    And the manifest declares harnesses for "claude-code"
    When I run "universal-plugin plugin build"
    Then the catalog entry for this plugin still carries the npm source
    And the catalog entry for this plugin carries the canonical manifest version
    And the exit code is 0

  Scenario: a catalog the repository does not carry is not created
    Given the project root is inside a repository that carries no marketplace catalog
    And the manifest declares harnesses for "codex"
    When I run "universal-plugin plugin build"
    Then no marketplace catalog is written
    And the exit code is 0

  Scenario: only the vendors being built are refreshed
    Given the repository carries both the Claude and the Codex catalog
    When I run "universal-plugin plugin build --vendor codex"
    Then ".agents/plugins/marketplace.json" is refreshed
    And ".claude-plugin/marketplace.json" is unchanged

  Scenario: --dry-run plans the refresh and writes nothing
    Given the repository carries a catalog whose entry for this plugin is out of date
    When I run "universal-plugin plugin build --dry-run"
    Then the catalog is reported as planned
    And the catalog file is unchanged

  # ── Dependencies against the refreshed catalogs (ADR-0018) ──

  Scenario: a bare dependency the catalog does not list warns and names both fixes
    Given the project root is inside a repository that carries ".claude-plugin/marketplace.json"
    And that catalog lists only this plugin
    And the manifest declares harnesses for "claude-code" and the dependency "cyber-asana"
    When I run "universal-plugin plugin build"
    Then stderr contains "dependency \"cyber-asana\" is not listed in \".claude-plugin/marketplace.json\""
    And that warning names "marketplace add" and "allowCrossMarketplaceDependenciesOn"
    And the exit code is 0

  Scenario: --strict-dependencies fails on a dependency the catalog cannot resolve
    Given the project root is inside a repository that carries ".claude-plugin/marketplace.json"
    And that catalog lists only this plugin
    And the manifest declares harnesses for "claude-code" and the dependency "cyber-asana"
    When I run "universal-plugin plugin build --strict-dependencies"
    Then the exit code is 1

  Scenario: a dependency qualified with the catalog's own name is not held to its listing
    Given the project root is inside a repository that carries ".claude-plugin/marketplace.json" named "uip-pods-local"
    And that catalog lists only this plugin
    And the manifest declares harnesses for "claude-code" and the dependency "cyber-asana@uip-pods-local"
    When I run "universal-plugin plugin build"
    Then the build reports no dependency issue

  Scenario: a dependency qualified with another marketplace needs that marketplace allowed
    Given the project root is inside a repository that carries ".claude-plugin/marketplace.json"
    And the manifest declares harnesses for "claude-code" and the dependency "cyber-asana@cyberuni"
    When the catalog does not list "cyberuni" in allowCrossMarketplaceDependenciesOn
    Then the build warns that the dependency is refused at install
    When the catalog lists "cyberuni" in allowCrossMarketplaceDependenciesOn
    Then the build reports no dependency issue

  Scenario: a dependency that names its source is listed in the catalog
    Given the project root is inside a repository that carries ".claude-plugin/marketplace.json"
    And the manifest declares the dependency { "name": "cyber-asana", "source": { "source": "npm", "package": "cyber-asana" } }
    When I run "universal-plugin plugin build"
    Then the catalog lists "cyber-asana" with that npm source
    And the build reports no dependency issue
    And the derived Claude Code manifest declares the dependency without "source"

  Scenario: a dependency without a source is never added to the catalog
    Given the project root is inside a repository that carries ".claude-plugin/marketplace.json"
    And the manifest declares harnesses for "claude-code" and the dependency "cyber-asana"
    When I run "universal-plugin plugin build"
    Then the catalog does not list "cyber-asana"

  Scenario: a catalog of a runtime that reads no dependency is not checked
    Given the project root is inside a repository that carries ".agents/plugins/marketplace.json"
    And the manifest declares harnesses for "codex" and the dependency "cyber-asana"
    When I run "universal-plugin plugin build"
    Then the build reports no dependency issue

  # ── Script entries compile into self-contained .mjs (ADR-0019) ──
  # A skill linked or copied on its own (pnpm, a plugin cache) cannot reach back into its package, so
  # each declared entry compiles into one file that imports nothing but Node built-ins.

  Scenario: a script entry compiles into a self-contained .mjs in the skill
    Given the manifest declares scripts { "skills/demo/scripts/a.mjs": "src/a.ts" }
    And "src/a.ts" is TypeScript that imports only Node built-ins
    When I run "universal-plugin plugin build --format json"
    Then the exit code is 0
    And "skills/demo/scripts/a.mjs" exists and carries no type annotation
    And the result's scripts lists "skills/demo/scripts/a.mjs" with status "compiled"
    And running "node skills/demo/scripts/a.mjs" from any directory succeeds

  Scenario: a script entry's dependencies are inlined and minified
    Given the manifest declares scripts { "skills/demo/scripts/a.mjs": "src/a.ts" }
    And "src/a.ts" imports an installed package "tiny"
    When I run "universal-plugin plugin build"
    Then "skills/demo/scripts/a.mjs" imports nothing but Node built-ins
    And its code is minified

  Scenario: an entry that imports another CLI script runs only its own CLI
    Given the manifest declares scripts { "skills/demo/scripts/a.mjs": "src/a.ts" }
    And "src/a.ts" and "src/lib.ts" each guard a CLI on import.meta.url being the main module
    And "src/a.ts" imports "src/lib.ts"
    When I run "universal-plugin plugin build"
    And I run "node skills/demo/scripts/a.mjs --help"
    Then only the CLI of "src/a.ts" runs

  Scenario: a compiled script embeds the package, bin, plugin version and command map
    Given plugin.json carries version "1.2.3"
    And packagePath names a package.json with name "@acme/demo", version "0.0.0-development" and bin "demo"
    And the manifest declares scripts { "skills/demo/scripts/a.mjs": { "source": "src/a.ts", "command": "task get" } }
    When I run "universal-plugin plugin build"
    Then "skills/demo/scripts/a.mjs" assigns globalThis.__SKILL_SCRIPT__ = { "package": "@acme/demo", "bin": "demo", "version": "1.2.3", "entry": "skills/demo/scripts/a.mjs", "commands": { "task get": "skills/demo/scripts/a.mjs" } }

  Scenario: a compiled script under a skill's evals folder embeds no version
    Given plugin.json carries version "1.2.3"
    And the manifest declares scripts { "skills/demo/evals/setup/s.mjs": "src/a.ts", "skills/demo/scripts/a.mjs": "src/a.ts" }
    When I run "universal-plugin plugin build"
    Then the header of "skills/demo/evals/setup/s.mjs" has no "version" key
    And the header of "skills/demo/scripts/a.mjs" embeds version "1.2.3"

  Scenario: a forwarder under a skill's evals folder keeps its version
    Given plugin.json carries version "1.2.3"
    And the manifest declares scripts { "skills/demo/evals/demo.mjs": { "forward": "demo" } } for its own package
    When I run "universal-plugin plugin build"
    Then the header of "skills/demo/evals/demo.mjs" embeds version "1.2.3"

  Scenario: a version bump leaves a compiled eval script unchanged
    Given "skills/demo/evals/setup/s.mjs" was compiled at plugin version "1.0.0"
    And plugin.json now carries version "1.1.0" and the source is unchanged
    When I run "universal-plugin plugin build --dry-run --format json"
    Then the result's scripts lists "skills/demo/evals/setup/s.mjs" with status "unchanged"

  Scenario: --dry-run reports a compiled eval script that carries a version as stale
    Given "skills/demo/evals/setup/s.mjs" was compiled with a "version" key in its header
    When I run "universal-plugin plugin build --dry-run --format json"
    Then the result's scripts lists "skills/demo/evals/setup/s.mjs" with status "stale"

  Scenario: the scripts declaration never reaches a derived manifest
    Given the manifest declares harnesses for "claude-code" and scripts { "skills/demo/scripts/a.mjs": "src/a.ts" }
    When I run "universal-plugin plugin build"
    Then ".claude-plugin/plugin.json" has no "scripts" key

  Scenario: --dry-run reports a current compiled script as unchanged
    Given "skills/demo/scripts/a.mjs" was compiled and nothing has changed since
    When I run "universal-plugin plugin build --dry-run --format json"
    Then the result's scripts lists "skills/demo/scripts/a.mjs" with status "unchanged"

  Scenario: --dry-run reports a compiled script behind its source as stale
    Given "skills/demo/scripts/a.mjs" was compiled and "src/a.ts" has changed since
    When I run "universal-plugin plugin build --dry-run --format json"
    Then the result's scripts lists "skills/demo/scripts/a.mjs" with status "stale"
    And "skills/demo/scripts/a.mjs" is unchanged

  Scenario: --dry-run reports a compiled script behind only on its version as version
    Given "skills/demo/scripts/a.mjs" was compiled at plugin version "1.0.0"
    And plugin.json now carries version "1.1.0" and the source is unchanged
    When I run "universal-plugin plugin build --dry-run --format json"
    Then the result's scripts lists "skills/demo/scripts/a.mjs" with status "version"

  Scenario: a dynamic import left to run time does not fail a script entry
    Given the manifest declares scripts { "skills/demo/scripts/a.mjs": "src/a.ts" }
    And "src/a.ts" imports an installed package that calls "import(id)" with a variable
    And the package also dynamically imports one of its own modules the file inlines
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And the result's scripts lists "skills/demo/scripts/a.mjs" with status "compiled"
    And "skills/demo/scripts/a.mjs" keeps the "import(id)" call

  Scenario: a script entry's alias and keepNames reach the bundle
    Given the manifest declares scripts { "skills/demo/scripts/a.mjs": { "source": "src/a.ts", "alias": { "tiny": "tiny/esm.js" }, "keepNames": true } }
    And "src/a.ts" imports "tiny" and prints the name of a function it inlines
    When I run "universal-plugin plugin build"
    Then "skills/demo/scripts/a.mjs" inlines "tiny/esm.js" in place of "tiny"
    And running "node skills/demo/scripts/a.mjs" prints the function's original name

  Scenario: --check passes when every compiled script is current
    Given "skills/demo/scripts/a.mjs" was compiled and nothing has changed since
    When I run "universal-plugin plugin build --check"
    Then the exit code is 0

  Scenario: --check fails naming each compiled script that is behind
    Given "a.mjs" and "b.mjs" were compiled
    And "src/a.ts" has changed since and "b.mjs" was deleted
    When I run "universal-plugin plugin build --check"
    Then the exit code is 1
    And stderr contains "a.mjs (stale), b.mjs (missing)"
    And "a.mjs" is unchanged and "b.mjs" is not written

  Scenario: --dry-run exits 0 when a compiled script is behind
    Given "skills/demo/scripts/a.mjs" was compiled and "src/a.ts" has changed since
    When I run "universal-plugin plugin build --dry-run"
    Then the exit code is 0

  Scenario: a plugin whose compiled scripts nothing checks is warned about
    Given the plugin at "packages/b" declares scripts { "skills/demo/scripts/a.mjs": "src/a.ts" }
    And no package.json script and no workflow runs "plugin build --check" for it
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And stderr contains "b (packages/b) declares 1 compiled skill script, but no package.json script or CI workflow runs \"plugin build --check\" for it"
    And stderr contains "\"check\": \"universal-plugin plugin build --check --root packages/b\""

  Scenario: a plugin whose compiled scripts a script checks is not warned about
    Given the manifest declares scripts { "skills/demo/scripts/a.mjs": "src/a.ts" }
    And the plugin root's package.json has the script "check": "universal-plugin plugin build --check"
    When I run "universal-plugin plugin build"
    Then stderr does not contain "compiled skill script"

  Scenario: a workspace package is not covered by its sibling's check
    Given "packages/a" and "packages/b" each declare a compiled script
    And only "packages/a/package.json" has a script running "plugin build --check"
    When I run "universal-plugin plugin build" in "packages/b"
    Then stderr contains "b (packages/b) declares 1 compiled skill script"

  Scenario: a workflow check in the plugin's working directory covers it
    Given the plugin at "packages/a" declares a compiled script
    And a workflow step with "working-directory: packages/a" runs "universal-plugin plugin build --check --root ."
    When I run "universal-plugin plugin build" in "packages/a"
    Then stderr does not contain "compiled skill script"

  Scenario: a script entry that cannot be made self-contained fails
    Given the manifest declares harnesses for "claude-code" and scripts { "a.mjs": "src/a.ts" }
    And "src/a.ts" imports "not-installed", which resolves nowhere
    When I run "universal-plugin plugin build"
    Then the exit code is 1
    And stderr contains "Failed to compile src/a.ts"
    And ".claude-plugin/plugin.json" is written

  Scenario: a script entry whose source is missing fails
    Given the manifest declares scripts { "a.mjs": "src/missing.ts" }
    When I run "universal-plugin plugin build"
    Then the exit code is 1
    And stderr contains "script source \"src/missing.ts\" for a.mjs not found"

  Scenario: a compiled script over the size budget warns
    Given a script entry that compiles to more than 150 KB
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And stderr contains a warning naming the size, the 150 KB budget, and "forward"

  Scenario: a compiled script keeps a dependency's invisible characters escaped
    Given a script entry that inlines a dependency whose string literal is '\u{FEFF}'
    When I run "universal-plugin plugin build"
    Then the compiled script holds "\uFEFF" and no raw U+FEFF

  Scenario: an invisible character the build cannot escape warns
    Given a script entry whose source holds a raw U+200B in a comment
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And stderr contains a warning naming the compiled file, its line and column, and "U+200B"

  # ── A skill's links stay inside its folder (issue #177) ──
  # pnpm links or copies each skill folder on its own, so a link that climbs out of it resolves to
  # nothing there.

  Scenario: a relative link that leaves the skill folder warns
    Given a skill "demo" whose "SKILL.md" links to "../../readme.md" on line 5
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And stderr contains a warning naming "skills/demo/SKILL.md:5" and "../../readme.md"

  Scenario: a relative link that stays inside the skill folder is not reported
    Given a skill "demo" whose "references/r.md" links to "../SKILL.md"
    When I run "universal-plugin plugin build"
    Then stderr contains no warning about a link outside the skill folder

  # ── Governance copies retired (ADR-0017) ──
  # The build no longer copies governances into skills; a skill loads a reference through the
  # reference skill. A committed references/governances/ folder is skill content like any other.

  Scenario: the build leaves a skill's references/governances/ folder as it is
    Given a skill "init" with "references/governances/plugin-design.md" whose text differs from the plugin's "references/plugin-design.md"
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And "skills/init/references/governances/plugin-design.md" is unchanged
    And the result reports no governance copy

  Scenario: --help prints a concise reference
    When I run "universal-plugin plugin build --help"
    Then the exit code is 0
    And stdout contains a synopsis, the flags, and one example

  Scenario: a leftover launchers key warns and writes nothing
    Given the extension declares launchers { "pods": "dist/cli.js" }
    When I run "universal-plugin plugin build"
    Then the exit code is 0
    And stderr contains "launchers is no longer supported"
    And "bin/pods" is not written
    And ".claude-plugin/plugin.json" has no "launchers" key

  Scenario: a forward entry writes a forwarding script with the plugin version
    Given the package "demo-pkg" has bin "demo" and plugin.json has version "1.2.0"
    And the extension declares scripts { "skills/demo/scripts/demo.mjs": { "forward": "demo" } }
    When I run "universal-plugin plugin build"
    Then "skills/demo/scripts/demo.mjs" embeds package "demo-pkg", bin "demo", version "1.2.0" and forward "own"
    And "skills/demo/scripts/demo.mjs" has no hashbang
    And the scripts rows report "skills/demo/scripts/demo.mjs" as "compiled"

  Scenario: a forward entry for another package keeps its pinned version
    Given the extension declares scripts { "skills/demo/scripts/other-cli.mjs": { "forward": "other-cli", "package": "other-pkg", "version": "3.4.5" } }
    When I run "universal-plugin plugin build"
    Then "skills/demo/scripts/other-cli.mjs" embeds package "other-pkg", bin "other-cli", version "3.4.5" and forward "pinned"
    And "universal-plugin plugin version 2.0.0" leaves its version at "3.4.5"
    And "universal-plugin publish check-version" does not compare it

  Scenario: --check reports a missing forwarder
    Given a built forward entry whose file was deleted
    When I run "universal-plugin plugin build --check"
    Then the exit code is 1
    And stderr names the forwarder as behind

  Scenario: --check reports a forwarder behind on its version
    Given a built forward entry, and plugin.json's version moved without a stamp
    When I run "universal-plugin plugin build --dry-run"
    Then the scripts rows report the forwarder as "version"

  Scenario: a forward entry not named after its CLI fails and writes nothing
    Given the extension declares scripts { "skills/demo/scripts/run.mjs": { "forward": "demo" } }
    When I run "universal-plugin plugin build"
    Then stderr contains "must be named demo.mjs"
    And the scripts row for "skills/demo/scripts/run.mjs" is "failed"
    And the exit code is 1
    And "skills/demo/scripts/run.mjs" is not written

  Scenario: --check fails on a forward entry not named after its CLI
    Given the extension declares scripts { "skills/demo/scripts/run.mjs": { "forward": "demo" } }
    When I run "universal-plugin plugin build --check"
    Then stderr contains "must be named demo.mjs"
    And the scripts row for "skills/demo/scripts/run.mjs" is "failed"
    And the summary's failed count is 1
    And the exit code is 1

  Scenario: a forward entry for an undeclared bin warns and writes nothing
    Given the package "demo-pkg" has bin "demo"
    And the extension declares scripts { "skills/demo/scripts/nope.mjs": { "forward": "nope" } }
    When I run "universal-plugin plugin build"
    Then stderr contains "is not a bin of demo-pkg"
    And "skills/demo/scripts/nope.mjs" is not written

  Scenario: a forward entry for another package without a version warns
    Given the extension declares scripts { "skills/demo/scripts/other-cli.mjs": { "forward": "other-cli", "package": "other-pkg" } }
    When I run "universal-plugin plugin build"
    Then stderr contains "pin its version"
    And "skills/demo/scripts/other-cli.mjs" is not written

  Scenario: a forward entry for a plugin that ships to no package fails the build
    Given plugin.json sets "packagePath" but ".agents/universal-plugin.json" does not
    And the extension declares scripts { "skills/demo/scripts/demo.mjs": { "forward": "demo" } }
    When I run "universal-plugin plugin build"
    Then stderr contains "ships to no package"
    And the scripts row for "skills/demo/scripts/demo.mjs" is "failed"
    And stdout contains the aggregate summary "built 1, skipped 0, failed 1, scripts 1"
    And the exit code is 1

  Scenario: the forwarder runs the checkout's bin with node
    Given a forwarder for "demo" inside a checkout whose package.json is "demo-pkg" with bin "demo"
    When I run "node skills/demo/scripts/demo.mjs a 'b c' --flag"
    Then the checkout's bin receives the arguments "a", "b c", "--flag"
    And the exit code is the bin's exit code
    And npx is not run

  Scenario: the forwarder warns when the build output is older than src
    Given that checkout's bin imports "../esm/cli.mjs"
    And the checkout has a ".git" entry at or above the package folder
    And it has a file under "src/" newer than everything under "esm/"
    When I run the forwarder
    Then stderr warns that "esm/" is older than src
    And stderr says the CLI ran anyway
    And the checkout's bin still runs

  Scenario: the forwarder does not warn in an installed copy
    Given that checkout's bin imports "../esm/cli.mjs"
    And no ".git" entry exists at or above the package folder, or a "node_modules" folder lies on the way
    And it has a file under "src/" newer than everything under "esm/"
    When I run the forwarder
    Then stderr is empty
    And the checkout's bin still runs

  Scenario: the forwarder does not warn when it cannot tell the build output
    Given that checkout's bin imports nothing outside "bin/"
    And it has a file under "src/" newer than the bin
    When I run the forwarder
    Then stderr is empty

  Scenario: an unbuilt checkout runs the pinned package through npx
    Given a checkout of "demo-pkg" whose bin imports "../esm/cli.mjs" and has no "esm/" folder
    When I run "node skills/demo/scripts/demo.mjs a"
    Then it runs "npx -y demo-pkg@1.2.0 a"
    And the checkout's bin is not run

  Scenario: a checkout whose bin computes its import path runs the pinned package through npx
    Given a checkout of "demo-pkg" whose bin runs "await import(`../${out}/cli.mjs`)"
    When I run "node skills/demo/scripts/demo.mjs a"
    Then it runs "npx -y demo-pkg@1.2.0 a"
    And the checkout's bin is not run

  Scenario Outline: the forwarder reads no import or require in a comment or a literal
    Given a checkout of "demo-pkg" whose bin is one complete file that has <text>
    When I run "node skills/demo/scripts/demo.mjs a"
    Then the checkout's bin receives the arguments "a"
    And npx is not run

    Examples:
      | text                                             |
      | "import('./types')" in a comment                 |
      | "require('./config')" in a string                |
      | the comment "// plugins are loaded with require(id)" |
      | "require(id)" in a template literal              |
      | "require(" in a regular expression               |

  Scenario Outline: the forwarder reads no path in a function or method named require or import
    Given a checkout of "demo-pkg" whose bin is one complete file that has <code>
    When I run "node skills/demo/scripts/demo.mjs a"
    Then the checkout's bin receives the arguments "a"
    And npx is not run

    Examples:
      | code                                            |
      | the function "function require(id) { return id }"  |
      | the object method "require(id) { return id }"   |
      | the class method "import(x) { return x }"       |
      | the method call "o.require(id)"                 |

  Scenario: a copied forwarder runs the pinned package through npx
    Given the forwarder copied into a folder with no matching package.json above it
    When I run "node <copy>/demo.mjs a b"
    Then it runs "npx -y demo-pkg@1.2.0 a b"
    And the exit code is npx's exit code

  Scenario: a forwarder for another package runs its pinned version through npx
    Given a pinned forwarder for "other-cli" of "other-pkg" at "3.4.5", inside a checkout of "demo-pkg"
    When I run the forwarder with "x"
    Then it runs "npx -y other-pkg@3.4.5 x"

  Scenario: doctor warns with file and line when a skill runs npx on the own package
    Given the plugin's package is "demo-pkg" and "skills/demo/SKILL.md" line 9 runs "npx -y demo-pkg@1.0.0 build"
    When I run the doctor script
    Then it reports an "own-package-runner" finding with severity "low"
    And the detail contains "skills/demo/SKILL.md:9"
    And the repair names the forward entry "skills/demo/scripts/demo-pkg.mjs": { "forward": "demo-pkg" }
    And the repair names "node <this skill's folder>/scripts/demo-pkg.mjs"
    And the repair does not recommend a launcher or a per-command script

  Scenario Outline: doctor reads a runner call with options before the own package
    Given the plugin's package is "demo-pkg" and a skill runs "npx <options>demo-pkg@1.0.0 build"
    When I run the doctor script
    Then it reports an "own-package-runner" finding

    Examples:
      | options                      |
      |                              |
      | --yes                        |
      | --yes --prefix=/tmp/x        |
      | --yes --prefix /tmp/x        |

  Scenario: doctor reads pnpm exec on the own bin too
    Given the package "demo-pkg" has bin "demo" and a skill runs "pnpm exec demo plugin build"
    When I run the doctor script
    Then it reports an "own-package-runner" finding

  Scenario: doctor ignores npx on another package
    Given a skill runs "npx other-tool build" and "npx demo-pkg-extra build"
    When I run the doctor script
    Then it reports no "own-package-runner" finding

  Scenario: doctor flags a runner line beside a forwarder for the same CLI
    Given the plugin declares "skills/demo/scripts/demo-pkg.mjs" with forward "demo-pkg"
    And "skills/demo/SKILL.md" line 3 runs "npx -y demo-pkg@1.0.0 build --root ."
    When I run the doctor script
    Then it reports a "runner-beside-forwarder" finding with severity "low"
    And the detail contains "skills/demo/SKILL.md:3" and "skills/demo/scripts/demo-pkg.mjs"
    And it reports no "own-package-runner" finding

  Scenario: a forwarder in another skill does not clear the runner
    Given the plugin declares "skills/other/scripts/demo-pkg.mjs" with forward "demo-pkg"
    And "skills/demo/SKILL.md" runs "npx demo-pkg build"
    When I run the doctor script
    Then it reports an "own-package-runner" finding
