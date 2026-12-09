# State in PR #2461's description that resource subscriptions cover only the catalog URIs and that the run resource's description changed

**Complexity: 1/10** — no production lines or files changed, 6 description requirements, 0 new test scenarios (p=2.95)

## Goal

PR #2461's description says modern-era instances advertise `resources.subscribe` and that catalog changes are published, but it never says the capability is advertised for the whole server while only the catalog URIs publish updates, that a subscription to a `harness://runs/<runId>` link is acknowledged but never updated, or that the run resource's advertised description gained a sentence saying so. The branch already ships all of this through `product/plans/complete/state-catalog-only-resource-subscriptions.md`. A reviewer or delegating-client author who trusts the description could build a caller that waits on a run-link subscription that never fires, and would not know an existing resource's metadata changed. This fix corrects the description only; code, tests, specs, and help stay as they are.

## Requirements

1. The PR body's paragraph that begins "Local clients on the 2026-07-28 MCP protocol can also subscribe" says that `resources.subscribe` is advertised for the whole modern instance that has a catalog reader. From the entry: "say that the server-wide subscribe capability covers only the catalog URIs".
2. The same paragraph says that only `models://catalog` and `models://catalog/<harness>` publish `notifications/resources/updated`. From the entry: "that only `models://catalog` and `models://catalog/<harness>` publish `notifications/resources/updated`".
3. The same paragraph says that a subscription to a `harness://runs/<runId>` link is acknowledged but receives no update when the run settles, anchored to `publishes no update to a subscribed run link when the run settles` in `src/mcp/manager-http.test.ts`. From the entry: "a subscription to a `harness://runs/<runId>` link is acknowledged but receives no update when the run settles".
4. The same paragraph says that the run resource's advertised description now says it sends no change notifications and points callers at the `harness` tool's `status` or `result` actions, anchored to `describes the run resource as sending no change notifications` in `src/mcp/catalog-resource.test.ts`. From the entry: "the run resource's advertised description ... now says so and points callers at the `harness` tool's `status` or `result` actions".
5. The "Not exercisable in a browser" paragraph names the run-link case and its test. From the entry: "add a matching 'Not exercisable in a browser' mention for the run-link case".
6. Every other paragraph of the PR body, and the PR title, stay byte-for-byte unchanged. From the task: "Correct only paragraphs the resolved work item names, preserving everything else exactly."

## Design decisions

- Apply the correction with `gh pr edit --body-file ./temp/pr-body.md` after the push, built from the live body read with `gh pr view --json body`, so the unedited paragraphs are carried over verbatim (see Assumptions 1).
- Add the new sentences after the paragraph's "Only modern-era instances advertise `resources.subscribe` ..." sentence and before "The far endpoint sends no notifications", so the capability scope sits next to the sentence that introduces the capability.
- Extend the existing "Not exercisable in a browser" list with one more item rather than adding a new paragraph, matching how that paragraph already names each case with its test.
- Cite tests by name rather than by line number or commit SHA, matching the description's existing anchors and the task's rule against change-set statistics and SHAs.
- Change no code, tests, specs, or help: `product/specs/mcp-server.md` and `product/specs/remote-server.md` already state the catalog-only scope (see Assumptions 4 and 5).

## Preserved behavior

1. The run resource's advertised description keeps its sentence "It sends no change notifications, so wait for a run with the harness status or result action."; the description edit must not drift from what the server advertises. Pinned by `describes the run resource as sending no change notifications` in `src/mcp/catalog-resource.test.ts`.
2. A subscription to a run link stays acknowledged with no update at settlement; the description must describe the shipped behavior, not a different one. Pinned by `publishes no update to a subscribed run link when the run settles` in `src/mcp/manager-http.test.ts`.
3. Only modern instances with a catalog reader advertise `resources.subscribe`. Pinned by `advertises resource subscriptions only to modern-era instances` in `src/mcp/catalog-resource.test.ts`.

## Assumptions

1. The paragraph to correct is in the live PR body and reads "Local clients on the 2026-07-28 MCP protocol can also subscribe. `src/mcp/catalog-updates.ts` listens for the models manager's `changed` event ...", read with `gh pr view 2461 --json body`.
2. The subscribe capability is switched on per instance at `src/mcp/handler.ts:68`: "`const subscribable = ctx.era === 'modern' && readCatalog !== undefined;`".
3. The run resource description at `src/mcp/handler.ts:42` reads "`'The snapshot of one delegated harness run: the same JSON the harness result action returns. '`" followed by "`'It sends no change notifications, so wait for a run with the harness status or result action.'`".
4. `product/specs/mcp-server.md:83` already states "Change notifications are published only for `models://catalog` and the `models://catalog/<harness>` URIs."
5. `product/specs/remote-server.md:1111` already states the far endpoint "sends none for a run's `harness://runs/<runId>` link either".

## Existing functionality

1. The test `describes the run resource as sending no change notifications` at `src/mcp/catalog-resource.test.ts:51` pins the run template's metadata; cite it as evidence.
2. The test `publishes no update to a subscribed run link when the run settles` at `src/mcp/manager-http.test.ts:1034` pins the absent run update; cite it as evidence.
3. The fix plan `product/plans/complete/state-catalog-only-resource-subscriptions.md` records the repair whose effect this description now reports.

## Implementation steps

1. Promote this plan and remove the resolved entry from `product/backlog/pull-request.md`, restoring the empty skeleton. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Commit and push to `mcp-model-catalog`.
3. After the push, read the live body, add the sentences described in Requirements 1–4 to the subscription paragraph and the run-link item from Requirement 5 to the "Not exercisable in a browser" paragraph, write the full body to `./temp/pr-body.md`, and apply it with `gh pr edit --body-file`.

## Tests

This is a documentation-only plan with no code changes, so no tests are added. The two existing tests named under Preserved behavior must keep passing untouched, and the PR description is verified by reading it.

## Out of scope

- Any change to code, tests, specs, or `help/`.
- The PR title and every paragraph not named in Requirements.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the updated PR body with `gh pr view 2461 --json body` and confirm the subscription paragraph names the whole-instance capability, the catalog-only update scope, the acknowledged-but-silent run-link subscription, and the changed run resource description pointing at `status` or `result`, and that "Not exercisable in a browser" names the run-link test. Diff the new body against the old one and confirm only those two paragraphs changed; any other changed line shows the edit overreached.
