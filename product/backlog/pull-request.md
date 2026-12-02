<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add memory stores to the retention-setting and startup-sweep descriptions that still list only the older swept artifacts.

Existing Issue: The `logRetentionInDays` row of the application-config spec and the startup sweep step of the CLI spec list the artifacts the launch sweep deletes and leave out memory stores, so the pages that describe the retention setting never say that it also deletes whole stores, judged as one unit across three files, or that a value of `0` removes every store from earlier runs. Severity: 3/10

Existing Risk: 3/10 - A user who sets a short retention window or `0` to trim logs loses shared memory stores that no page about that setting warned about, and a maintainer reading the startup steps misses that the sweep now covers a directory with its own unit-removal rule.

Proposal Risk: 1/10 - Only spec prose changes, so it goes wrong only by contradicting the state-directory and agent-memory specs, which a side-by-side read would show.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "add memory stores to the retention setting and startup sweep specs". In product/specs/application-config.md, extend the `logRetentionInDays` row to name memory stores under `.janissary/memory/`, to say that a store is kept or removed as one unit whose newest file among the `.sqlite`, `-wal`, and `-shm` files decides, instead of by the single file suffix the row gives for the other directories, and that `0` removes every store last modified before launch; link `[[agent-memory]]` and `[[state-directory]]` rather than restating the removal order. In product/specs/cli.md, extend step 5 of the startup sequence, the one that starts the background sweep, to include memory stores in what the sweep deletes, with the same link. Leave product/specs/state-directory.md and product/specs/agent-memory.md as they are, since they already carry the rule. No code or test changes; after the edit, read the four specs side by side and confirm they agree on the unit rule.


* Correct the pull request description's claim that the depth-limit test uses 5000 open parentheses, which the test does not.

Existing Issue: The description says the test that refuses a query nested past the depth limit asserts it for 5000 open parentheses, while that test passes 500 open parentheses followed by one word, and a 5000-character query is refused as too long before nesting is ever checked, so the sentence names an input that would never reach the code it cites. Severity: 2/10

Existing Risk: 3/10 - A reviewer relying on the description believes the depth refusal was exercised at ten times the size that the test really uses, and the stated input would in fact be answered by the length refusal, so the claim misdescribes which limit the test pins.

Proposal Risk: 1/10 - Only one number in the description changes, and the remaining risk is a future edit to the test that again drifts from the sentence, which the anchor beside it would expose.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "correct the description's 5000-parenthesis claim for the depth-limit test". In the pull request description's Behavior examples, in the bullet that begins "A query nested past 100 groups is refused as `nested too deeply`", the sentence about the test "refuses a query nested past the depth limit instead of overflowing the stack" says it asserts the refusal for 5000 open parentheses. The test in src/memory/query.test.ts passes 500 open parentheses followed by `a`. Replace the figure with 500 and name no larger one, since the length limit refuses anything past 1000 characters first. Leave the rest of the bullet, including the pointer to `group` and `MAX_GROUP_DEPTH` in src/memory/query.ts, as it is. Do not change the test or any code, and read the other numeric claims in the same section against their tests while editing.


* Name the code path or test assertion that proves each Do and Expect line of the scratch-instance verification step in the pull request description.

Existing Issue: Step 15 of the description's How to verify is a long walkthrough of dialog clicks and `memory` commands with expected outputs, and none of its Do or Expect lines names the code path or test assertion that proves it, so a reader cannot check a claim such as the one-hit search result or the SQL browser tab title against the code. Severity: 2/10

Existing Risk: 3/10 - The only steps a reviewer can follow end to end carry no pointer to the behavior they claim, so a mismatch between the expected text and the code, like the one found in the depth-limit sentence, would go unnoticed until someone runs the instance by hand.

Proposal Risk: 1/10 - Adding anchors changes no behavior, and the only way it goes wrong is naming a test that does not assert the expected text, which opening the named test would show.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "add code and test anchors to the scratch-instance step of the description's How to verify". In step 15, follow each expectation with its anchor: the Memory checkbox placed right after MCP server and cleared and disabled when MCP is unchecked map to the tests "places Memory directly after MCP server in the checkbox order" and "unchecking MCP server clears and disables Memory" in web/src/harness/HarnessLaunchDialog.test.tsx and to `nextFields` in web/src/harness/harness-launch-selection.ts; `No memory stores.` maps to the test "prints No memory stores. when no line survives" in src/memory/list.test.ts and `memoryStoreListText`; the `{"id":1}` answer maps to "records a title, content, and references and reads them back" in src/memory/actions.test.ts and `recordMemory`; the list line of local date, two spaces, and id maps to "prints datetime, two spaces, and uuid, newest first" in the same list test file; the one-hit search result maps to the hit-shape cases in src/memory/search.test.ts and `searchRecords` in src/memory/records.ts; the SQL browser tab titled with the id maps to "dispatches sql file with the unquoted absolute path, even when it holds a space" in src/commands/memory.test.ts and `memoryOpenTarget` in src/memory/open.ts; and the seven-line usage for `memory bogus` maps to the "returns the usage text for %s" cases in src/memory/command.test.ts and `MEMORY_USAGE`. Open each named test before citing it and cite only assertions that really check the stated text. Do not change code or tests.


* Build the memory usage text and the agent primer's syntax lines from one table so the two cannot drift.

Existing Issue: The seven-line usage text and the per-form syntax strings of the agent primer repeat the same command lines verbatim in two constants of one module, and only the usage text is pinned in full, so a change to one form's syntax can leave the printed usage and the syntax an agent is taught disagreeing. Severity: 2/10

Existing Risk: 3/10 - A later change to an option or a form updates the usage a person sees but not the syntax an ask or tell agent is taught, producing agent commands the parser answers with the usage text, a failure only a live agent run would show.

Proposal Risk: 1/10 - It is a pure refactor pinned by the existing exact-text assertion for the usage text and the primer cases, so a misstep would show as a changed line in one of those.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "derive the memory usage text from the same table as the primer syntax lines". In src/memory/command.ts, make the ordered form table that `memoryPrimer` filters, `MEMORY_FORMS`, the single source of each form's syntax: add the `open` form to it, marked as not offered to agents so `memoryPrimer` and `MEMORY_PRIMER` still leave it out, and build `MEMORY_USAGE` from it with the leading `Usage: ` on the first line and the aligned indent on the rest, so the seven lines come out byte for byte as they do now. The existing assertion on `MEMORY_USAGE` in src/memory/command.test.ts and the primer cases in the same file must keep passing untouched. Add one case there asserting that every syntax line of the full-grant primer appears as a line of `MEMORY_USAGE`, so a future edit to one side fails the suite. Leave the sample lines in src/commands/memory.ts and the help page as they are, since they are examples rather than syntax.

