# docs(help): correct the mcp help page's harness tool, token, and run resource sentences

**Complexity: 1/10** — help-page wording only, 0 production lines and files, 6 requirements (p=2.95)

## Goal

The `mcp` help page tells a user that the `harness` tool lets "a delegated child … ask its caller a question", but a child asks its caller with the `question` tool and `audience` `caller`. It also says the server-wide token is for "the existing tools", though every `harness` action is refused without a harness's scoped bearer, and it never mentions the `harness://runs/<runId>` resource. A user reading in-app help would try the wrong tool or the wrong token and get refusals the page doesn't explain. Rewording those sentences in `help/mcp.md` makes the page match the tools.

## Requirements

1. The tools paragraph says the `harness` tool lets a harness launch and manage a delegated child, report its progress, and hand in its result, with no claim that `harness` carries a child's question, per the entry: "reword the tool sentence so `harness` launches and manages delegated children".
2. The tools paragraph says a delegated child asks its caller with `question` and `audience` `caller`, per the entry: "a child asks its caller with `question` and `audience` `caller`".
3. The page says `harness` answers only a harness's own scoped bearer, per the entry: "add that `harness` answers only a harness's scoped bearer".
4. The token sentence no longer says the server-wide token covers "the existing tools"; it names the tools that accept it and the ones that need the scoped token, per the Existing Issue: "says the server-wide token is for 'the existing tools' though every `harness` action is refused without a harness's scoped bearer".
5. One sentence names the read-only `harness://runs/<runId>` resource, per the entry: "add one sentence naming the `harness://runs/<runId>` resource".
6. The running block's four lines, including `tools: question, memory, web, open, edit, harness`, stay unchanged, per the entry: "`src/commands/mcp.test.ts` must keep passing".

## Design decisions

- Name the token split by tool (`question`, `memory`, and `web` accept the server-wide token; `open`, `edit`, and `harness` need the harness's scoped token), because the spec's server paragraph says the server-wide token "keeps authenticating the existing tools" while `open`, `edit`, and `harness` refuse a call without a launch identity ([Assumption 3](#assumptions), [Assumption 4](#assumptions)).
- Fold the scoped-bearer rule for `harness` into the existing sentence "They answer only to that harness's own scoped bearer." by widening its subject to `open`, `edit`, and `harness`, rather than adding a parallel sentence.
- Describe the run resource as read-only and readable by the caller that owns the run, returning the same snapshot as `result`, matching the spec's run-resource paragraph ([Assumption 5](#assumptions)).
- Edit only `help/mcp.md`. The spec already describes all three facts, and user and developer documentation belong to `update-documentation.md`.

## Preserved behavior

1. The `mcp` command keeps printing the four-line running block ending `tools: question, memory, web, open, edit, harness`; a regression would change the advertised tool list. Pinned by the running-state case in `src/commands/mcp.test.ts`, which compares against `RUNNING_OUTPUT`. No code changes here, so it keeps passing.

## Assumptions

1. `src/harness/delegation/tool.ts:22` `'Launch and manage a delegated harness child.'` is the `harness` tool's own description, and its actions (`tool.ts:13` `'launch', 'list', 'status', 'result', 'send', 'answer', 'cancel', 'progress', 'complete'`) include no action for a child to ask a question.
2. `src/mcp/tools.ts:69` `'Omit for the human panel. Use "caller" from a delegated child to ask the harness that launched this tab instead.'` is the `question` tool's `audience` field, so a child's question to its caller goes through `question`.
3. `product/specs/mcp-server.md:67` "Every action requires a resolved caller identity: a scoped bearer carries its harness's launch identity, and the shared server token carries none." settles that `harness` refuses the server-wide token.
4. `product/specs/mcp-server.md:7` "the server-wide token keeps authenticating the existing tools" and `:41` "They answer only to a verified scoped bearer carrying its harness's launch identity." settle which tools accept which token.
5. `product/specs/mcp-server.md:73` "The same endpoint registers the run resource, a read-only `harness://runs/{runId}` template. The caller that owns the run can read it and gets the same snapshot the `result` action returns" and `src/harness/delegation/run-status.ts:23` `export const RUN_RESOURCE_TEMPLATE = runLink('{runId}');` settle the resource.

## Existing functionality

1. `help/mcp.md:21` already carries the tools paragraph and the sentence "They answer only to that harness's own scoped bearer."; the edit widens it in place.
2. `help/mcp.md:23` carries the token sentence to correct.

## Implementation steps

1. In `help/mcp.md`, reword the tools paragraph so `harness` launches and manages a delegated child, reports progress, and hands in its result, and a delegated child asks its caller with `question` and `audience` `caller`. Widen "They answer only to that harness's own scoped bearer." to cover `open`, `edit`, and `harness`, and add one sentence naming the read-only `harness://runs/<runId>` resource. In the server paragraph, replace "the server-wide token for the existing tools" with the per-tool split. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Help-page wording only, with no code changes; no tests are added. `src/commands/mcp.test.ts` keeps passing because the printed block is unchanged. Verify by reading the page against `src/harness/delegation/tool.ts`, `src/mcp/tools.ts`, and `product/specs/mcp-server.md`.

## Out of scope

Any change to server or web code, specs, `help/commands.md`, and anything under `documentation/user-documentation/` or `documentation/developer-documentation/`. The other entries in `product/backlog/pull-request.md` are untouched.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `help/mcp.md`: the tools paragraph must credit a child's question to `question` with `audience` `caller`, say `harness` answers only a scoped bearer, and name `harness://runs/<runId>`; the server paragraph must not say "the existing tools". A child's question still credited to `harness`, or a token sentence still saying "the existing tools", shows the edit is incomplete.
