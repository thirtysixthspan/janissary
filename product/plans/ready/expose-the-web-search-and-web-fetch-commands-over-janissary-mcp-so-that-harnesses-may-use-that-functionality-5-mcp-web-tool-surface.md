# Surface the MCP web tool to harness callers

**Complexity: 4/10** — about 8 added production lines across 3 edited files, driven by 10 requirements and 7 test scenarios (p=5.13).
Source plan: `./product/plans/complete/expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality.md`.
Depends on: `expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality-3-mcp-web-tool-schema.md`, `expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality-4-local-mcp-web-tool-execution.md`.

## Goal

Make the already-executing `web` tool discoverable and understandable to a harness. This subplan writes the `tools/list` description and its two worked examples, adds the startup instruction sentence, derives the `mcp` status line from the tool registry, and brings `help/mcp.md` and the MCP, web search, and web fetch specs in line with the delivered contract. It changes no execution behavior and adds no new tool: the tool's schema, registration, and executor already landed in the earlier subplans, and this one only supplies the text a harness reads and the records that describe it.

## Requirements

1. “`tools/list` includes `web` with one worked example per action.” The advertised `web` description carries exactly one `search example:` line and exactly one `fetch example:` line, and they are `search example: {"action":"search","query":"IANA example domains","results":3}` and `fetch example: {"action":"fetch","url":"https://example.com/","provider":"local"}`. The `web` entry itself is registered by the executor subplan; this subplan supplies the description text that carries the examples.
2. “MCP startup instructions include the selected sentence introducing `web`.” The sentence is ``Use `web` with action `search` to search the public web or action `fetch` to read a public page.``, and `MCP_INSTRUCTIONS` contains it.
3. “Use the startup sentence below also as the first sentence of its description.” The advertised `web` description's first line is that same sentence, byte for byte, so the two surfaces cannot drift apart.
4. “Running `mcp` displays `tools: question, memory, web` when the server is running.”
5. “The application’s `mcp` command prints `tools: question, memory, web` on the fourth line of the running status block.” The line stays fourth, after `status:`, `url:`, and `port:`.
6. Every advertised `web` field keeps the description the schema subplan wrote, and this subplan adds, removes, and retypes no field of `webInputSchema`.
7. `help/mcp.md` records this contract: its running block's tools line and the sentence naming the tools the server exposes.
8. `product/specs/mcp-server.md` records this contract: how many tools the server advertises and in which order, the `web` tool's advertised description and worked examples, the startup instructions, and the `mcp` status block.
9. `product/specs/web-search.md` and `product/specs/web-fetch.md` record the MCP `web` tool beside the typed command and the ACP tool, without restating the grammar, output, or refusal texts those specs already own.
10. The claim “There is no function-calling tool, MCP server, or JSON form” in `product/specs/web-fetch.md:77` is corrected, because the MCP `web` tool is exactly such a form.

## Design decisions

- Keep the description, the startup instructions, and the status text in the modules that already own them: `src/mcp/web-tool.ts`, `src/mcp/instructions.ts`, and `src/commands/mcp.ts`. Do not add a second source of the tool list.
- Own the startup sentence once, as an exported constant `WEB_STARTUP_SENTENCE` declared in `src/mcp/instructions.ts` and imported by `src/mcp/web-tool.ts` to build `WEB_DESCRIPTION`, so the description's first line and the instructions cannot drift. `src/mcp/web-tool.ts` keeps exactly the four exports the schema subplan gives it — `WEB_TOOL`, `WEB_DESCRIPTION`, `webInputSchema`, and `validateWebArgs` — because that subplan's own check asserts exactly those four; the new constant is a second export of `instructions.ts`, which has no such claim. Neither new import forms a cycle: `src/mcp/instructions.ts` imports nothing today, and assumption 13 covers the registry import.
- Append the sentence as the last element of the `MCP_INSTRUCTIONS` array, after `When JANISSARY_MEMORY is not set, do not use \`memory\`.`, so the existing `question` and `memory` guidance keeps both its order and its text.
- Shape `WEB_DESCRIPTION` the way `MEMORY_DESCRIPTION` is shaped: an array of lines joined with a newline, each worked example alone on its line as `<action> example: {json}`. Its value is exactly three lines — the startup sentence, then the `search example:` line, then the `fetch example:` line — and no further prose, because the per-field guidance already rides the schema's field descriptions, which requirement 6 forbids editing.
- Touch no `.describe()` text, no schema field, and no validator in `src/mcp/web-tool.ts`; the schema subplan owns all three (requirement 6).
- Derive the running block's tools line from `TOOLS` instead of repeating the names: print `tools: ` followed by the names the registry holds, in registry order, joined with `, `. The executor subplan appends `web` third, so the derived line is `tools: question, memory, web`, and a later tool cannot leave the status line stale. Import `TOOLS` as a value from `../mcp/tools.js` — relative server imports carry the `.js` extension (`eslint.config.mjs:135`) — and keep the existing `McpStatus` type import.
- Leave the stopped branch of `render` byte for byte as it is, and change no other line of the block.
- Leave `src/mcp/manager.test.ts` and `src/mcp/handler.test.ts` unedited. The executor subplan already widens the `tools/list` names assertion at `src/mcp/manager.test.ts:314` to the three registered names, and `capturedCallback` in `src/mcp/handler.test.ts:23` compares each registration against `TOOLS[index]` itself, so a description assertion there would compare a value with itself. The description and the instructions are asserted once, through the real SDK, in `src/mcp/handler-schema.test.ts`.
- Update only the claims this contract contradicts, and link rather than restate. In `product/specs/mcp-server.md` that is the opening sentence saying the server exposes two tools, the sentence saying it advertises two tools with `question` first and `memory` second, the paragraph describing the startup instructions, and the `mcp` status block; in `product/specs/web-fetch.md` it is the “no MCP server” sentence; `product/specs/web-search.md` gains the MCP tool beside its existing `### Agent tool` section. New MCP-tool paragraphs link `[[mcp-server]]` for the schema and refusals and link `[[web-search]]` and `[[web-fetch]]` for the grammar and output.
- Write nothing about the far-side endpoint. The remote paragraphs of `product/specs/mcp-server.md`, including the claim that the endpoint advertises and serves both tools, belong to `expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality-6-remote-mcp-web-and-offline-spawn.md`, which is what makes the far side answer `web` at all; this subplan must not record a remote behavior that has not landed.
- Keep `help/mcp.md` a help-page edit only: change its running-block tools line and its sentence naming the exposed tools, add no command row and no new help page, and leave its link to the MCP server documentation page as it is. No page under `documentation/` is edited, and none is named as a requirement.
- Keep `src/mcp/web-tool.ts` inside the 200-line rule at `eslint.config.mjs:62`. The change adds one import and grows the description from one line to three, so no extraction is planned. If `max-lines` still trips, move the description text into a new sibling module `src/mcp/web-description.ts`, import it into `src/mcp/web-tool.ts`, and keep `WEB_DESCRIPTION` exported from `src/mcp/web-tool.ts` as a locally declared const; never compact, strip, or delete an existing line to make room.

## Preserved behavior

1. Authentication protects the MCP handler, and an unauthenticated call never reaches a tool; this subplan adds no path around the bearer check. The existing test `answers 401 for an unauthenticated /mcp request without reaching the MCP handler` in `src/mcp/listener.test.ts` must keep passing.
2. Typed web commands append exactly one result to the originating transcript, never zero and never two, and this subplan edits neither the command parsers nor the runners. The existing test `runs the entry point and appends the input and output once` in `src/commands/web.test.ts` must keep passing.
3. A remote `question` call is still relayed and answered locally, and no relay frame carries a `web` call. The existing test `relays a question as mcp-call and settles it when mcp-result arrives` in `src/remote/serve-mcp.test.ts` must keep passing.
4. Remote `memory` still works during a link outage and sends no relay frame. The existing test `answers a memory call while the link is down and sends no frame` in `src/remote/serve-mcp.test.ts` must keep passing.
5. The initialize result still carries exactly `MCP_INSTRUCTIONS`, so appending a sentence must not fork the constant from what the server sends. The existing test `carries the approved instructions in the initialize result` in `src/mcp/handler-schema.test.ts` must keep passing.
6. The `question` tool's advertised description keeps its panel-direction guidance, so no other tool's description is rewritten. The existing test `tells MCP callers to leave typed-answer control directions out of question text` in `src/mcp/handler-schema.test.ts` must keep passing.
7. The stopped `mcp` block still prints only `status: not running` and `reason: <reason>`, with no tools line and no url line. The existing test `prints only status and reason when the server is not running` in `src/commands/mcp.test.ts` must keep passing.
8. The `mcp` command still appends its block through the existing command-bar and transcript path, with no new panel, key binding, or focus behavior. The existing test `appends through the invocation path when invoked` in `src/commands/mcp.test.ts` must keep passing.
9. The `mcp` command still prints no token and reads state only through the manager's status API. The existing test `never prints the token in either state and never reads localLaunch` in `src/commands/mcp.test.ts` must keep passing.

## Assumptions

1. The handler registers every definition in `TOOLS` with its description. `src/mcp/handler.ts:17`, `for (const definition of TOOLS) {`.
2. The startup instructions are a single joined string. `src/mcp/instructions.ts:1`, `export const MCP_INSTRUCTIONS = [`.
3. The `mcp` command renders its status as a plain text block. `src/commands/mcp.ts:5`, `function render(status: McpStatus): string {`.
4. The tool registry is the single list of advertised tools. `src/mcp/tools.ts:61`, `export const TOOLS: readonly ToolDefinition[] = [`.
5. Search results are a Markdown list with no header line. `product/specs/web-search.md:51`, “The output is a Markdown list with no header line.”
6. The handler hands each definition's description to the SDK, which is what makes that description the advertised `tools/list` text. `src/mcp/handler.ts:20`, `{ description: definition.description, inputSchema: definition.inputSchema },`.
7. The running block's tools line is a literal today rather than derived. `src/commands/mcp.ts:11`, `'tools: question, memory',`.
8. The stopped block is a fixed two-line template carrying no tools line. `src/commands/mcp.ts:14`, ``return `status: not running\nreason: ${status.reason}`;``.
9. The existing instructions test pins the initialize result to the constant. `src/mcp/handler-schema.test.ts:102`, `expect((result as { instructions?: string }).instructions).toBe(MCP_INSTRUCTIONS);`.
10. The existing command test pins the exact running block. `src/commands/mcp.test.ts:10`, `const RUNNING_OUTPUT = 'status: running\nurl: http://127.0.0.1:43127/mcp\nport: 43127\ntools: question, memory';`.
11. A real-SDK test already reads one advertised tool out of `tools/list`. `src/mcp/handler-schema.test.ts:45`, `async function listQuestionTool(): Promise<ToolMetadata | undefined> {`.
12. The description constant this subplan rewrites is delivered by the schema subplan as `WEB_DESCRIPTION` in `src/mcp/web-tool.ts`, which does not exist yet.
13. The registry module's own imports reach only Zod, the memory tool, the memory validator, `lenient`, and the question validator, none of which imports a command module, so importing `TOOLS` into `src/commands/mcp.ts` forms no cycle. `src/mcp/tools.ts:2`, `import { MEMORY_DESCRIPTION, memoryInputSchema } from '../memory/tool.js';`.
14. The MCP spec states the two-tool contract this change contradicts. `product/specs/mcp-server.md:17`, “The server advertises two tools, `question` first and `memory` second”, and `product/specs/mcp-server.md:3`, “today it exposes two, `question` (see [[agent-questions]]) and `memory` (see [[agent-memory]])”.
15. The fetch spec states that no MCP form of the tool exists. `product/specs/web-fetch.md:77`, “There is no function-calling tool, MCP server, or JSON form”.
16. The help page shows the same two-tool status line. `help/mcp.md:11`, `tools: question, memory`.
17. The help page names only the two tools the server exposes today. `help/mcp.md:21`, “The `question` tool puts a question to you in a tab, and the `memory` tool lets agents in one harness session search and record shared notes.”
18. The `tools/list` names assertion pins the advertised names in registry order, so a fourth entry or a reordering fails it. `src/mcp/manager.test.ts:314`, `expect(payload.result.tools.map((tool) => tool.name)).toEqual(['question', 'memory']);`.
19. The MCP spec's `mcp` command section prints the same two-tool line. `product/specs/mcp-server.md:61`, `tools: question, memory`.
20. The MCP spec already records the startup instructions as one paragraph that lists what they tell the agent. `product/specs/mcp-server.md:47`, “The server also sends instructions to the harness when a session starts”.

## Existing functionality

1. `src/mcp/tools.ts:61`, `export const TOOLS: readonly ToolDefinition[] = [`, is the registry both `tools/list` and the derived status line read.
2. `src/mcp/handler.ts:17`, `for (const definition of TOOLS) {`, is the registration walk that advertises each entry's description, so a description edit needs no handler change.
3. `src/mcp/instructions.ts:1`, `export const MCP_INSTRUCTIONS = [`, is the startup instructions string the new sentence joins.
4. `src/commands/mcp.ts:5`, `function render(status: McpStatus): string {`, is the running and stopped status renderer.
5. `src/mcp/tools.ts:69`, `'ask example: {"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}',`, is the worked-example line format the two `web` examples mirror.
6. `src/memory/tool.ts:27`, `export const MEMORY_DESCRIPTION = [`, is the description-constant shape `WEB_DESCRIPTION` follows: an array joined with a newline whose example lines read `<action> example: {json}`.
7. `src/mcp/handler-schema.test.ts:92`, `describe('MCP server instructions', () => {`, is the existing initialize-result test the new sentence assertion extends.
8. `src/mcp/handler-schema.test.ts:45`, `async function listQuestionTool(): Promise<ToolMetadata | undefined> {`, is the existing real-SDK `tools/list` read the `web` description assertion follows.
9. `src/commands/mcp.test.ts:10`, `const RUNNING_OUTPUT = 'status: running\nurl: http://127.0.0.1:43127/mcp\nport: 43127\ntools: question, memory';`, is the exact-output pin the derived tools line updates.
10. `scripts/diff-checks.mjs:60`, `if (hasHelpMarkdownChanges(files)) {`, is what makes a `help/mcp.md` edit add `npm run test:server -- src/commands.test.ts` to `check-diff`.
11. `src/commands.test.ts:321`, `it('has a help page for each command row and no orphan command pages', () => {`, is the help-page invariant that forbids adding a page for a tool that is not a command.

## Implementation steps

1. Land the sentence and the description in one checkpoint, because the description's first line is that sentence. In `src/mcp/instructions.ts`, declare and export `WEB_STARTUP_SENTENCE` and append it as the last element of `MCP_INSTRUCTIONS`. In `src/mcp/web-tool.ts`, import that constant and rebuild `WEB_DESCRIPTION` as the three-line array joined with a newline, leaving `webInputSchema`, `validateWebArgs`, and every `.describe()` text untouched, and leaving `src/mcp/tools.ts` and `src/mcp/handler.ts` unedited. Build and verify with `$janissary/scripts/run.mjs check-diff`; the initialize-result test compares against `MCP_INSTRUCTIONS` and the handler test compares each registration against `TOOLS`, so neither goes red here.
2. In `src/commands/mcp.ts`, replace the literal tools line in `render`'s running branch with the names `TOOLS` registers, in registry order, joined with `, `, and add the value import of `TOOLS` from `../mcp/tools.js`. In the same checkpoint, update `RUNNING_OUTPUT` and the four-line expectation in `src/commands/mcp.test.ts` to end with `tools: question, memory, web`, because that test pins the exact block and goes red the moment the line changes. Leave the stopped branch and every other line alone. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Extend `src/mcp/handler-schema.test.ts` with the description and instructions assertions in `Tests`, reading the advertised `web` entry through the real SDK the way `listQuestionTool` reads `question`. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Update `help/mcp.md`, `product/specs/mcp-server.md`, `product/specs/web-search.md`, and `product/specs/web-fetch.md` for requirements 7 through 10, editing only the claims named in `Design decisions` and naming no page under `documentation/`. Build and verify with `$janissary/scripts/run.mjs check-diff`; the help edit makes that command also run `src/commands.test.ts`, which must stay green with no new command row and no new help page.

Steps land in that order. Step 2 carries its test update in the same checkpoint because the exact-output test pins the old line. Step 3 depends on step 1's text and step 4 on nothing but the landed behavior. Every checkpoint here is green only after the schema and executor subplans have landed, because step 1 edits `WEB_DESCRIPTION` in the module the schema subplan delivers and step 2's derived line reads the three-entry registry the executor subplan registers.

## UI design

1. The harness discovers `web` through `tools/list`; its description's first line is the startup sentence, followed by one worked example per action, each on its own line.
2. The application's `mcp` command prints `tools: question, memory, web` as the fourth line of the running block, in the existing command bar and transcript.
3. The startup instructions gain the sentence introducing `web` as their last sentence, with the existing `question` and `memory` guidance unchanged.
4. No new application surface is created: a pending `web` call, its result text, and its cancellation stay in the harness's own MCP view, and no panel, key binding, or focus behavior is added.

## Tests

- `src/mcp/handler-schema.test.ts`, through the real SDK: the advertised `web` entry's description starts with the startup sentence, contains `search example: {"action":"search","query":"IANA example domains","results":3}`, and contains `fetch example: {"action":"fetch","url":"https://example.com/","provider":"local"}`; `MCP_INSTRUCTIONS` contains that sentence; and the initialize result still equals the constant. Covers requirements 1, 2, and 3.
- `src/commands/mcp.test.ts`: the running block is exactly the four lines ending `tools: question, memory, web`, and the stopped block is still its two lines with no tools line. Covers requirements 4 and 5.
- Requirement 6 needs no new test: the schema subplan's advertised-schema assertions in `src/mcp/web-tool.test.ts` already pin every field description, and they must keep passing.
- No test asserts help-page or spec text, because documentation is not tested; the reading-based check in `Verification` covers requirements 7 through 10.

## Out of scope

No change to tool execution, validation, provider selection, the destination policy, the per-endpoint cache, the remote endpoint, or offline spawn handling; no new tool, command, or application panel, and no page under `documentation/`. The pending-call view, the result text including the fetch continuation line, and cancellation are the executor subplan's delivered behavior and stay exactly as it left them. The remote paragraphs of `product/specs/mcp-server.md`, including the claim that the endpoint advertises and serves both tools, belong to `expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality-6-remote-mcp-web-and-offline-spawn.md`. No restating of the web grammar, output, or refusal texts in the new spec paragraphs, and no rename of any existing test.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Start Janissary, run `mcp`, and confirm the running block's fourth line is exactly `tools: question, memory, web`; stop the server and confirm the stopped block still has only `status: not running` and `reason: <reason>`. Launch `harness codex as web-check -w` and ask it to list the `janissary` tools; confirm `web` appears with one `search example` and one `fetch example` in its description, and that the startup instructions contain the sentence ``Use `web` with action `search` to search the public web or action `fetch` to read a public page.``. A missing tool, a wrong list order, or an absent example fails the check.

Then read `help/mcp.md`, `product/specs/mcp-server.md`, `product/specs/web-search.md`, and `product/specs/web-fetch.md` and confirm: the help page's running block and its tool sentence name three tools; the MCP spec no longer says the server advertises two tools, and its `mcp` block shows `tools: question, memory, web`; both web specs record the MCP `web` tool beside the typed command and the ACP tool; and `product/specs/web-fetch.md` no longer claims there is no MCP server form. A spec still saying two tools, a help page still showing `tools: question, memory`, or a new paragraph that restates the web grammar fails the check.
