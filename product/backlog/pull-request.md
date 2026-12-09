<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Bring the pull request description up to date with the subscription-scope repair: say that the server-wide subscribe capability covers only the catalog URIs and that the run resource's advertised description changed.

Existing Issue: The description says modern-era instances advertise `resources.subscribe` and that catalog changes are published, but it never says that the capability is advertised for the whole server while only the `models://catalog` URIs ever publish updates, that a subscription to a `harness://runs/<runId>` link is acknowledged but never updated, or that the run resource's advertised description gained a sentence saying so, all of which the diff ships through its fix plan. Severity: 3/10

Existing Risk: 3/10 - A reviewer or a delegating-client author who trusts the description would read `resources.subscribe: true` as covering every resource on the endpoint and could build a caller that waits on a run-link subscription that never fires, and a reviewer would not know an existing resource's advertised metadata changed in this pull request.

Proposal Risk: 1/10 - The description and the shipped behavior agree; the remaining risk is a client that ignores both the description and the run resource's own metadata, which only a run-notification feature would remove.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "state in the PR description that resource subscriptions cover only the catalog URIs and that the run resource's description changed". In the PR body's paragraph that begins "Local clients on the 2026-07-28 MCP protocol can also subscribe", add one or two sentences saying that `resources.subscribe` is advertised for the whole modern instance that has a catalog reader, that only `models://catalog` and `models://catalog/<harness>` publish `notifications/resources/updated`, that a subscription to a `harness://runs/<runId>` link is acknowledged but receives no update when the run settles, and that the run resource's advertised description (the `description` string in `registerRunResource` in `src/mcp/handler.ts`) now says so and points callers at the `harness` tool's `status` or `result` actions. Anchor the claims to `describes the run resource as sending no change notifications` in `src/mcp/catalog-resource.test.ts` and `publishes no update to a subscribed run link when the run settles` in `src/mcp/manager-http.test.ts`, and add a matching "Not exercisable in a browser" mention for the run-link case. Do not change code, tests, or specs: `product/specs/mcp-server.md` and `product/specs/remote-server.md` already state the catalog-only scope, so this is a description-only edit, and both named tests must keep passing untouched.
