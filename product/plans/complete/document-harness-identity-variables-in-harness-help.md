# docs(harness): document the harness identity variables on the harness help page

**Complexity: 1/10** — help-page paragraph only: 0 production lines and files, 6 requirements (p=2.95)

## Goal

`help/harness.md` lists the environment variables a harness launch gets, `CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS`, `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT`, and `JANISSARY_MEMORY`, but says nothing about `JANISSARY_HARNESS`, `JANISSARY_MODEL`, and `JANISSARY_EFFORT`, which this pull request now sets on every harness tab with or without MCP. Someone reading `help harness` can't learn that a tab can read its own harness, model, and effort, or that a launch on the defaults leaves model and effort unset. This plan adds one paragraph to the help page, taken from the spec's "Harness identity variables" section so the two agree.

## Requirements

1. `help/harness.md` says every harness launch gets `JANISSARY_HARNESS` holding its harness name. From the work item: "Document the new harness identity variables on the harness command's help page, beside the other environment variables it already lists."
2. The page says `JANISSARY_MODEL` and `JANISSARY_EFFORT` are set only when `--model` or `--effort` was given, so a launch on the default leaves the matching variable unset. From the backlog proposal: "plus `JANISSARY_MODEL` and `JANISSARY_EFFORT` only when `--model` or `--effort` was given."
3. The page says the variables are set with `--no-mcp` and `--offline` too, and on remote hosts. From the backlog proposal: "they're set with `--no-mcp` and `--offline` too and on remote hosts."
4. The page says a harness never inherits these variables from the process that started it. From the backlog proposal: "a harness never inherits them from the process that started it."
5. The page says the Codex configuration `janus init` installs passes them to commands Codex runs. From the backlog proposal: "the Codex configuration `janus init` installs passes them to Codex commands."
6. The new paragraph sits after the MCP and memory paragraphs, beside the variables the page already lists. From the backlog proposal: "After the MCP and memory paragraphs in help/harness.md, add a short paragraph."

## Design decisions

- Add one prose paragraph rather than a list or table, matching the page's existing paragraphs about MCP and memory variables (see Existing functionality 1).
- Place it directly after the memory paragraph at `help/harness.md:41` and before the Codex pre-approval line, so all launch environment variables read together and the Codex sentence sits next to the other Codex note (Assumption 1).
- Word every fact from the spec's "Harness identity variables" and "MCP server config" sections so the help and the spec cannot disagree (Assumptions 2 to 5).
- Leave out the far-host compatibility detail (an older far host sets none of the three) and delegated-child behavior; those are spec-level details and the work item names only the launch-facing facts.
- Touch no `documentation/` page; user and developer documentation is owned by `update-documentation.md`.

## Preserved behavior

1. The Commands table in `help/commands.md` stays sorted and every command keeps a matching help page; the regression to avoid is a help edit that breaks the `help commands` reading. Pinned by `src/commands.test.ts`, which reads the table through `help commands` and fails on an out-of-order row or a missing page. This plan does not touch `help/commands.md`, so the test must simply keep passing.

## Assumptions

1. `help/harness.md:41` is the memory paragraph, "A harness launched with MCP also gets a fresh memory store id in `JANISSARY_MEMORY`", and `help/harness.md:43` is the Codex line, "Codex pre-approves calls to Janissary's MCP tools by default".
2. `src/harness/scratch-dir.ts:24` `harnessIdentityEnv` always sets `[HARNESS_ENV.harness]: name` and sets model and effort only when defined: `...(model !== undefined && { [HARNESS_ENV.model]: model })`.
3. `src/harness/scratch-dir.ts:63` builds `base` from `harnessIdentityEnv(...)` outside the `mcp` block, so a `--no-mcp` or `--offline` launch still has the variables; both local and remote spawns call `harnessSpawnEnv`.
4. `src/pty.ts:63` applies `withoutHarnessIdentity(withoutMcpEnvironment(process.env))` to a harness launch, and `src/remote/serve-harness-env.ts:32` applies `withoutHarnessIdentity` on the far host, so no launch inherits the variables.
5. `.codex/config.toml:29` to `:31` include `JANISSARY_HARNESS`, `JANISSARY_MODEL`, and `JANISSARY_EFFORT`, and `product/specs/harness.md:453` states "The Codex configuration installed or refreshed by `janus init` passes `JANISSARY_TAB`, `JANISSARY_HARNESS`, `JANISSARY_MODEL`, and `JANISSARY_EFFORT` to commands Codex runs."

## Existing functionality

1. `help/harness.md:39` to `:41`, the MCP and memory paragraphs, are the prose pattern to match: one paragraph naming each variable in backticks and stating when it is set and how to opt out.
2. `product/specs/harness.md:457` "### Harness identity variables" is the source of truth for the facts the paragraph states.

## Implementation steps

1. Insert one paragraph into `help/harness.md` between the memory paragraph (line 41) and the Codex pre-approval line (line 43). It states, in the page's voice: every harness launch gets `JANISSARY_HARNESS` with its harness name; `JANISSARY_MODEL` and `JANISSARY_EFFORT` are set only when `--model` or `--effort` was given, so a launch on the default leaves them unset; they are set with `--no-mcp` and `--offline` too and on another host; a harness never inherits them from the process that started it; and the Codex configuration `janus init` installs passes them to commands Codex runs. Build command: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).

Example of the intended reading: after `harness codex --no-mcp --model gpt-5`, a shell command in that tab sees `JANISSARY_HARNESS=codex` and `JANISSARY_MODEL=gpt-5`, and no `JANISSARY_EFFORT`.

## Tests

Documentation-only plan with no code changes. No automated test pins the content of `help/harness.md` (`git grep -n "help/harness" -- src web/src scripts` finds nothing). Verify the page by reading it against `product/specs/harness.md` "Harness identity variables".

## Out of scope

- Any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Spec changes; `product/specs/harness.md` already describes the variables.
- The far-host compatibility note and delegated-child identity, which stay in the spec only.
- The pull request description and the other entries in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (as `npm --silent run check:diff -- --quiet`) and confirm it passes. Then read `help/harness.md` and confirm the new paragraph follows the memory paragraph, names all three variables, and agrees with `product/specs/harness.md` "Harness identity variables" on each fact: harness name always set, model and effort only when given, set without MCP and on remote hosts, never inherited, passed through by the `janus init` Codex configuration. The edit is incomplete if any of those five facts is missing or contradicts the spec.
