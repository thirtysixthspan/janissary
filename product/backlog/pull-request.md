<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request







* Handle the missing consumer so the admitted events opt-out actually silences lifecycle prompts.

Existing Issue: The new events field is validated and copied onto the normalized launch, but no run creation or event-delivery code ever reads it, so a caller that passes false still gets every started, blocked, resumed, progress, and terminal prompt written into its terminal. Severity: 6/10

Existing Risk: 6/10 - An MCP caller trusts the advertised schema description, opts out so it can read the outcome through result or status, and still receives the full stream of event prompts, so the public contract is misleading and the opt-out cannot be relied on.

Proposal Risk: 2/10 - Once the flag reaches the record and gates both queueing and delivery, the remaining hazard is accidentally cutting off caller-routed questions that share the caller write queue, which a focused regression test covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2459 "make the admitted events opt-out actually silence lifecycle prompts". Thread the events flag from NormalizedLaunch in src/harness/delegation/admission.ts through run creation in src/harness/delegation/run-service.ts onto the run record in src/harness/delegation/run-record.ts, under a name that does not collide with that record's existing events queue. Gate recordRunEvent in src/harness/delegation/events.ts and EventDelivery.start so an opted-out run queues and writes no lifecycle prompts, while status, list, send, cancel, settlement, result, and caller-routed questions in src/harness/delegation/caller-question.ts keep working as before. Both launch paths, src/harness/delegation/local-launch.ts and src/remote/serve-delegation-launch.ts, must honor it. Add tests beside the existing cases in src/harness/delegation/run.test.ts and src/harness/delegation/delivery.test.ts asserting that no prompts are written for events false while a caller-targeted question still reaches the caller's terminal; the existing default-delivery and retry-fingerprint tests cover the behavior that must not move.


* Update the harness tool spec to list the new events field and its advertised description.

Existing Issue: The harness tool section of the MCP server spec enumerates the fields launch reads and their schema descriptions, and that list and those descriptions were left unchanged when the events field and its description were added. Severity: 4/10

Existing Risk: 4/10 - A reader relying on the spec to learn what launch accepts misses the opt-out entirely, and the spec drifts further from the shipped tool schema with each new field.

Proposal Risk: 1/10 - This is documentation-only and the tool's schema and validation tests pin the behavior, so the only residual risk is a wording mismatch that a direct read of harnessInputSchema in src/mcp/tools.ts removes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2459 "update the harness tool spec to list the events field and its description". In product/specs/mcp-server.md under The harness tool, add events to the explicit list of optional fields that launch reads and add its description to the paragraph describing each field, including that it defaults to true, that passing false opts the run out of terminal lifecycle prompts, and that an explicit true is equivalent to omitting it for retry matching while false changes the retry key. Keep the rest of that section's wording and structure unchanged. The harness tool tests in src/mcp/handler.test.ts and the schema in src/mcp/tools.ts already pin the advertised text, so no behavior changes and no other spec needs editing for this documentation-only work.
