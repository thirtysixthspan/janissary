# Return a typed MCP failure for fetch pre-flight resolver errors

**Complexity: 3/10** — about 7 added lines in one production file, with 10 requirements and 5 test scenarios (p=4.68).

## Goal

Make the local MCP `web` tool answer a fetch whose hostname cannot be resolved with an ordinary, typed tool error instead of letting the pre-flight's DNS exception escape as an unhandled rejection. A harness that mistypes a URL gets readable failure text in its own call, while the existing public-destination refusal and every other executor path keep working exactly as before.

## Requirements

1. "an exception from `isPublicFetchDestination(request.url)`" must resolve the executor's promise rather than reject it.
2. That exception becomes "a typed MCP error result", so the result carries `isError: true`.
3. The result's text is the first line of the resolver error, matching "the same first-line error formatting the CLI path gets through `runFetchAttempt`".
4. "a resolver failure must remain an ordinary network-error failure, not a policy refusal", so its text is not `PUBLIC_FETCH_REFUSAL`.
5. "keep ... the exact refusal return", so a negative destination answer still returns the refusal constant verbatim.
6. "keep the early signal-aborted check", so an already-aborted call still returns `WEB_CANCELLED` before the destination check.
7. "Leave the runner's try/catch and its `WEB_CANCELLED` abort mapping unchanged."
8. The repair "must NOT add a second destination-policy decision".
9. The repair must NOT "change which destinations are allowed".
10. "never calls the fetch runner" when the destination predicate rejects.

## Design decisions

- Catch only the await of the destination predicate inside the `fetch` branch, and return the typed error result from that catch. A new local variable holds the predicate's verdict so the existing refusal check keeps its exact return statement.
- Format the caught error with `firstLine` from `src/models/providers/result.ts`, the helper `src/web/fetch/public-registry.ts` already uses for a failed `runFetchAttempt`, so the MCP path prints the same first-line text as the CLI path.
- Do not reclassify the caught error against `isPublicFetchRefusal` and do not call a second destination predicate: the resolver failure is just failure text, never a policy verdict, and the set of allowed destinations is untouched.
- Add no abort handling inside the new catch. The early `signal.aborted` check and the runner's existing abort-to-`WEB_CANCELLED` catch stay where they are, so the new catch cannot swallow a runner failure.
- Keep the fix in the two existing files. The executor stays far under the 200-line limit and the test file has room for one more case; relative imports keep the `.js` extension.
- Extend the executor test's partial module mock with a hoisted mock for `isPublicFetchDestination` that delegates to the real predicate by default. The new case overrides it once with a rejection, so the existing private-IP test still exercises the real detector.
- Do not change specs or help. No spec under `product/specs/` describes the MCP web executor's failure text — `product/specs/mcp-server.md` still lists only `question` and `memory` — and no help page describes this tool, so there is no affected statement to update here.

## Preserved behavior

1. A negative destination verdict still returns `Web fetch: only public HTTP(S) URLs are allowed.` verbatim; it must not return the resolver's first line or a wrapped `formatFailures` line when the predicate resolves `false`. The existing test `refuses a private IP literal before calling the fetch runner` pins this.
2. An already-aborted signal still returns `Web call cancelled.` without touching the destination predicate; it must not return resolver-failure text after the signal was aborted up front. The existing test `returns the cancelled result for an already-aborted signal without calling a runner` pins this.
3. A runner that rethrows an abort still maps to `Web call cancelled.`; it must not be reported as a resolver failure by the new catch. The existing test `returns the cancelled result when a runner rethrows an abort` pins this.
4. A runner rejection for any other reason still propagates; it must not be converted into a typed result by the new catch. The existing test `lets a runner rejection for another reason through` pins this.
5. A guarded fetch failure whose text carries the refusal sentence still returns the refusal constant verbatim; it must not be replaced by first-line error text. The existing test `returns the refusal constant verbatim for a wrapped fetch refusal text` pins this.

## Assumptions

1. The predicate is awaited before the runner and outside the runner's try/catch. `src/mcp/web-executor.ts:30`, `if (request.action === 'fetch' && !(await isPublicFetchDestination(request.url)))`.
2. An unresolvable hostname makes the resolver reject rather than return an empty answer. `src/web/fetch/public-destination.ts:14`, `const answers = await lookup(hostname, { all: true });`.
3. The CLI path already renders a thrown resolver error as one line. `src/web/fetch/public-registry.ts:45`, `return { kind: 'failed', reason: firstLine(error) };`.
4. The executor's result shape is a plain typed record. `src/mcp/tools.ts:7`, `export type ToolResult = { text: string; isError: boolean };`.
5. The executor test stubs the runners with partial module mocks so real guard modules still run. `src/mcp/web-executor.test.ts:17`, `vi.mock('../web/fetch/fetch.js', async (importOriginal) => {`.
6. The existing private-IP fetch test needs no resolver override. `src/mcp/web-executor.test.ts:119`, `it('refuses a private IP literal before calling the fetch runner', ...)`.

## Existing functionality

1. `src/models/providers/result.ts:41`, `export function firstLine(error: unknown): string`, supplies the one-line formatting with trailing punctuation stripped.
2. `src/web/fetch/public-registry.ts:44`, `} catch (error) {`, is the precedent for treating a resolver throw as an ordinary failed attempt.
3. `src/web/fetch/public-destination.ts:18`, `export async function isPublicFetchDestination(`, is the predicate whose rejection is being handled.
4. `src/web/fetch/public-destination.ts:7`, `export const PUBLIC_FETCH_REFUSAL = 'Web fetch: only public HTTP(S) URLs are allowed.';`, is the constant the refusal path returns unchanged.
5. `src/mcp/web-executor.ts:28`, `if (signal.aborted) return { text: WEB_CANCELLED, isError: true };`, is the early cancellation check the change keeps first.
6. `src/mcp/web-executor.ts:44`, `} catch (error) {`, is the runner-only try/catch the change leaves intact.
7. `src/mcp/web-executor.test.ts:12`, `const mocks = vi.hoisted(() => ({`, is the mock pattern the new case extends.

## Implementation steps

1. In `src/mcp/web-executor.ts`, import `firstLine` from `../models/providers/result.js`. Replace the single fetch pre-flight condition with a `fetch` branch that awaits `isPublicFetchDestination(request.url)` inside its own try/catch, returns `{ text: firstLine(error), isError: true }` from the catch, and returns the existing refusal constant verbatim when the awaited verdict is false. Leave the early signal check, the deps, the runner branches, and the runner try/catch untouched. Build and verify with `$janissary/scripts/run.mjs check-diff`; at this checkpoint the new behavior is covered by the existing tests and no test yet pins the new case.
2. In `src/mcp/web-executor.test.ts`, add a hoisted mock for `isPublicFetchDestination` and a partial mock of `../web/fetch/public-destination.js` that spreads the original module and delegates the predicate to the hoisted mock. Reset and default that mock to call the captured real predicate in `beforeEach`, so every existing test — including the private-IP refusal — keeps its current behavior. Add one test that overrides the mock to reject with a multi-line `getaddrinfo ENOTFOUND` error, awaits a fetch through `createWebExecutor`, and asserts the result is `{ text: <first line>, isError: true }` and that `runWebFetch` was never called. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A harness calling the `web` tool with a fetch action for an unresolvable hostname receives an MCP error tool result whose text is the resolver's first line, instead of losing the call to a transport-level exception.
2. A harness fetching a blocked private destination still receives the exact `Web fetch: only public HTTP(S) URLs are allowed.` error result, and a cancelled call still receives `Web call cancelled.`
3. No panel, key binding, layout, or other user-visible surface changes.

## Tests

- `src/mcp/web-executor.test.ts`, one new case: with `isPublicFetchDestination` mocked to reject with `getaddrinfo ENOTFOUND bad.example.` followed by another line, a `fetch` call resolves to `{ text: 'getaddrinfo ENOTFOUND bad.example', isError: true }` and never calls `runWebFetch`. Covers requirements 1, 2, 3, 4, and 10. The existing cases in that file continue to cover requirements 5, 6, and 7 and the preserved behaviors above.

## Out of scope

A second destination-policy decision, any change to which destinations are allowed, changes to `src/web/fetch/public-registry.ts`, `src/web/fetch/public-transport.ts`, or `src/web/fetch/public-destination.ts`, rewriting the abort mapping, spec and help edits, `documentation/user-documentation/` and `documentation/developer-documentation/`, the PR title and description, merging or closing the PR, and AI attribution in any produced file or commit.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Run `npx vitest run src/mcp/web-executor.test.ts` and confirm every case passes, including the new resolver-rejection case and the unchanged private-IP refusal case. Then start Janissary, run `mcp` for the endpoint URL, read the bearer token from `.janissary/mcp.json`, and POST a `tools/call` to the printed URL with that token in an `authorization: Bearer` header, an `accept` of `application/json, text/event-stream`, and a `mcp-protocol-version` header, calling `{"action":"fetch","url":"https://no-such-host.invalid/page"}`. Confirm an MCP error result whose text is the resolver's first line, such as `getaddrinfo ENOTFOUND no-such-host.invalid`, and not the public-destination refusal or a dropped connection. Calling `{"action":"fetch","url":"http://127.0.0.1/"}` must still return the exact refusal sentence.
