# Pre-approve the janissary MCP server's tools in the standard Claude settings

**Complexity: 1/10** — one added line in `.claude/settings.json`, 3 requirements, no tests or new units (p=3.00)

## Goal

A claude harness running in a project that Janissary initialized stops asking for permission each time it calls the janissary MCP server's `question` tool. Today the standard `.claude/settings.json` allows many shell commands but not that server, so the first question in every session raises a prompt. Adding the server-level rule to the standard file fixes that for new projects and for existing ones that re-run `janus init`.

## Requirements

1. Running `janus init` on a directory installs a `.claude/settings.json` whose `permissions.allow` list contains `mcp__janissary`. Source: the issue text "update claude configuration to permit janissary mcp commans without asking a permission prompt."
2. Running `janus init` on a project whose `.claude/settings.json` lacks `mcp__janissary` replaces that file with the standard one, so the entry appears.
3. The `mcp__janissary` entry is a server-level rule, so it covers the `question` tool and any other tool the janissary MCP server exposes later.

## Design decisions

- The entry is the server-level rule `mcp__janissary`, not `mcp__janissary__question`. The issue asks to permit janissary MCP commands in general, and the prompt quoted in the issue offers "don't ask again for janissary" at that granularity. This rests on assumption 3.
- The change goes in the root `.claude/settings.json`, because that is the only file `janus init` copies into a project. This rests on assumption 1.
- Every existing `allow` entry and the empty `attribution.commit` value stay as they are. The change adds one entry and nothing else.

## Preserved behavior

1. Re-running `janus init` overwrites the standard `.claude/settings.json` but keeps unrelated custom files under `.claude/`. The negative assertion is that a custom file must not be deleted or changed, and the standard file must not be left stale. The existing test `refreshes standard configuration while preserving custom files` in `src/project/init.test.ts` pins this.
2. The installed `.claude/settings.json` is a byte-for-byte copy of the root file. The negative assertion is that the installed copy must not differ from the root copy. The existing test `installs the standard Codex and Claude configurations` in `src/project/init.test.ts` pins this.

## Assumptions

1. `src/project/init.ts:22` declares `const CONFIG_DIRS = ['.codex', '.claude'];`, and `scaffoldProject` copies each directory from the installation root with `installConfigDirectory(path.join(import.meta.dirname, '../..', configDir), ...)`. So the root `.claude/settings.json` is the file projects receive.
2. `src/mcp/tools.ts:53` defines the only tool, `name: 'question'`, and `src/mcp/handler.ts:16` registers the server as `new McpServer({ name: 'janissary', ... })`. So the janissary MCP server currently exposes just the question tool.
3. `src/harness/mcp-args.ts:4` sets `const SERVER_NAME = 'janissary';`, and the claude harness gets the server through `--mcp-config`. Claude Code's rule `mcp__janissary` matches the tools of that server. This is Claude Code's documented rule syntax and is not verified in this repository, so the manual check below confirms it.

## Existing functionality

1. The `installConfigDirectory` copy in `src/project/init.ts`, which overwrites standard files and leaves other files alone.
2. The `permissions.allow` array in the root `.claude/settings.json`, which already lists entries such as `"Bash(npm *)"`. The new entry follows the same shape.

## Implementation steps

1. Add the string `"mcp__janissary"` to the `permissions.allow` array in the root `.claude/settings.json`. Append it after the last existing entry so the diff stays one line. Run `$janissary/scripts/run.mjs check-diff` to confirm the JSON still parses and the tests still pass.
2. Update `product/specs/cli.md`, in the `janus init` paragraph, with one sentence: the standard claude configuration pre-approves the tools of the `janissary` MCP server through the `mcp__janissary` rule, so calls to them raise no permission prompt. Behavior-only wording, with no file paths beyond what the paragraph already names. Run `$janissary/scripts/run.mjs check-diff`.

No `help/` page or user documentation page describes the Claude permission list, so neither changes. `documentation/user-documentation/workflows/creating-a-new-project.md` only says `.claude/settings.json` is installed, which stays true.

## User interface

None. The change adds no visible surface. The only effect a user sees is the absence of a permission prompt when the question tool runs.

## Tests

No new tests. The user waived them for this change ("no test required"). The existing tests `installs the standard Codex and Claude configurations` and `refreshes standard configuration while preserving custom files` in `src/project/init.test.ts` still run against the edited root file, and they keep the copy path covered. Requirements 1 to 3 are verified by the manual checks under Verification, not by new tests.

## Out of scope

- The user's own `~/.claude/settings.json`. Janissary does not write it, and this change does not touch it.
- Per-tool rules, such as `mcp__janissary__question`, and approval for other MCP servers.
- Any change to the janissary MCP server code or its tool list.
- Any change to the sandbox's settings carve-outs.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Confirm it passes, and that the new tests appear in the output.

Manual check: run `node bin/janus.mjs init <scratch-dir>` on an empty scratch directory, then read `<scratch-dir>/.claude/settings.json`. The `permissions.allow` array should contain `"mcp__janissary"`. A failure is a file that lacks the entry.

End-to-end check: open a janissary tab on that scratch project with a claude harness, and have it ask a question through the `question` tool. The question should appear in the tab with no "Do you want to proceed?" permission prompt first. A failure is a permission prompt naming the janissary question tool. If that prompt appears, the rule syntax in assumption 3 is wrong and the entry must change.
