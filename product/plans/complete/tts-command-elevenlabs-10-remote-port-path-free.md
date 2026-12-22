# Move the remote port's path-free web requests behind `pathFree()`

**Complexity: 3/10** — ~25 added lines, 3 edited files, 3 requirements, 12 retargeted test scenarios (p=4.85)

## Goal

A remote tab's `tts` will travel as a new path-free remote filesystem operation, like `web search` and `web fetch`. The remote port that sends those requests, `src/file-navigator/remote/port.ts`, is at the 200-line limit, so a new method cannot be added there. This subplan makes room with a pure refactor: the path-free requests move behind a new public `pathFree()` method built in a new module from the port's requester, and the web callers switch to it. No behavior changes; the `tts` request (`speak`) joins the new module in `tts-command-elevenlabs-11-remote-tts-operation.md`.

This is subplan 10 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on no earlier subplan.

## Requirements

1. `RemoteFileSystemPort` gains a public `pathFree()` method returning a `RemotePathFreeRequests` object with `webSearch(args)` and `webFetch(args)`, each sending the same `web-search` or `web-fetch` request with the same copied fields and resolving to the same reply text as the port's current methods. (Source design decision on `pathFree()`.)
2. The port's own `webSearch` and `webFetch` methods are removed, and every caller uses `port.pathFree().webSearch(...)` or `port.pathFree().webFetch(...)`, with no forwarding method left behind on the port. (Imports and barrel files: leave no forwarding re-export.)
3. `src/file-navigator/remote/port.ts` ends under 200 code lines (about 195) because the methods move out rather than being compacted. (Code guidelines § File size.)

## Design decisions

- A new `src/file-navigator/remote/port-path-free.ts` exports the `RemotePathFreeRequests` type (an object type with `webSearch(args: WebSearchCommand): Promise<string>` and `webFetch(args: WebFetchCommand): Promise<string>`) and `createPathFreeRequests(request: RemoteRequest): RemotePathFreeRequests`, whose `webSearch` and `webFetch` call the existing `remoteWebSearch(request, args)` and `remoteWebFetch(request, args)` from `src/file-navigator/remote/port-reads.ts`. Those helpers stay where they are and keep their field copying. It imports `RemoteRequest` as a type from `./port-git.js`, the helpers from `./port-reads.js`, and the command types from `../../web/search/command.js` and `../../web/fetch/command.js`, all with `.js` extensions. Open it with a short comment saying it holds the port's requests that carry no workspace path, extracted like `port-git.ts`. See [Assumption 1](#assumptions), [Assumption 2](#assumptions), and [Assumption 3](#assumptions).
- `pathFree()` is declared on `RemoteFileSystemPort` where `webSearch` and `webFetch` sit today (after `tailLines`), typed to return `RemotePathFreeRequests`, and returns `createPathFreeRequests(this.requester())`. The private `requester()` stays private, so the port keeps owning its session bookkeeping. A new object per call is cheap and holds no state; the requester is a closure over `this.request`, so an object taken before `dispose()` still sees the closed port. See [Assumption 4](#assumptions).
- `port.ts` drops its `WebSearchCommand` and `WebFetchCommand` type imports and drops `remoteWebFetch` and `remoteWebSearch` from its `./port-reads.js` import list, and adds one import of `createPathFreeRequests` and `type RemotePathFreeRequests` from `./port-path-free.js`. The comment above `requester()` that names `port-git.ts` and `port-moves.ts` as its users also names `port-path-free.ts`. See [Assumption 5](#assumptions).
- The `FileSystemPort` interface does not declare `webSearch` or `webFetch`, so no other port implements them; a repository grep for `port.webSearch`, `port.webFetch`, `.webSearch(`, and `.webFetch(` across `src/` and `web/src/` finds only the five files in the implementation step. Other `webSearch`/`webFetch` hits (`src/acp/workspace-runner.ts`, `src/remote/filesystem/web-search-operation.ts`, `src/remote/serve-*.test.ts`, `src/subagent/attempt-host.test.ts`) are the core functions in `src/web/search/search.ts` and `src/web/fetch/fetch.ts`, not port methods, and stay untouched.
- `src/web/search/tab-search.ts` and `src/web/fetch/tab-fetch.ts` change their `remote` callbacks to `(port, parsed) => port.pathFree().webSearch(parsed)` and `(port, parsed) => port.pathFree().webFetch(parsed)`. `src/web/tab-run.ts` is unchanged: its `remote` callback still receives a `RemoteFileSystemPort` and its `try`/`errorText` still turns a rejection into the printed line. See [Assumption 6](#assumptions), [Assumption 7](#assumptions), and [Assumption 8](#assumptions).
- In `src/web/search/tab-search.test.ts` and `src/web/fetch/tab-fetch.test.ts`, each remote-tab test hoists its spy into a local (`const webSearch = vi.fn()…` or `const webFetch = vi.fn()…`), builds the fake as `{ pathFree: () => ({ webSearch }) }` or `{ pathFree: () => ({ webFetch }) }`, and asserts on that local spy instead of `port.webSearch`/`port.webFetch`. The fakes need no other members because the mocked `withRemoteTabPort` types its `run` port as `unknown`. Test names and every other assertion stay as they are.
- The port tests in `src/file-navigator/remote/port.test.ts` under `describe('RemoteFileSystemPort.webSearch'…)` and `describe('RemoteFileSystemPort.webFetch'…)` call `h.port.pathFree().webSearch(...)` and `h.port.pathFree().webFetch(...)` instead, with their names and assertions unchanged. No separate `port-path-free.test.ts` is added: these retargeted tests exercise the new module through the real port.

## Preserved behavior

1. A remote tab's `web search` still runs on the remote machine after the `pathFree()` move. Regression to prevent: the moved method searching locally or dropping the request. Test: `src/web/search/tab-search.test.ts` "searches on the remote machine for a remote tab". (Source preserved behavior 7.)
2. A remote tab's `web fetch` still runs on the remote machine and is sent exactly once. Regression to prevent: the fetch falling back to the local `webFetch` core. Test: `src/web/fetch/tab-fetch.test.ts` "fetches on the remote machine for a remote tab".
3. A remote rejection is still printed unchanged rather than thrown or replaced by a local result. Regression to prevent: the rejection escaping `runWebSubcommandInTab`'s `try`. Test: `src/web/search/tab-search.test.ts` "returns a remote rejection %j unchanged".
4. Only the command's own fields cross the wire, so a stray property on the argument is never sent. Regression to prevent: the new module passing `args` through instead of calling `remoteWebSearch`. Test: `src/file-navigator/remote/port.test.ts` "sends exactly the five command fields and resolves to the reply text".
5. A path-free request on a disposed port rejects with `CLOSED_REASON` and sends no frame. Regression to prevent: `pathFree()` bypassing the port's `request` gate. Test: `src/file-navigator/remote/port.test.ts` "reports a request made after disposal without ever sending it" (in both the `webSearch` and `webFetch` blocks).
6. A remote `web fetch` still waits for the long deadline. Regression to prevent: the moved request losing the `LONG_RUNNING` timing, which is keyed on the operation name in `port-requests.ts`. Test: `src/file-navigator/remote/port.test.ts` "waits for the long deadline".

## Assumptions

1. The path-free web requests are helpers taking a `RemoteRequest`: `src/file-navigator/remote/port-reads.ts:128` `export async function remoteWebSearch(request: RemoteRequest, args: WebSearchCommand): Promise<string> {`.
2. The fetch helper has the same shape: `src/file-navigator/remote/port-reads.ts:139` `export async function remoteWebFetch(request: RemoteRequest, args: WebFetchCommand): Promise<string> {`.
3. `RemoteRequest` is the requester type exported from the git helpers module: `src/file-navigator/remote/port-git.ts:12` `export type RemoteRequest = <K extends RemoteFilesystemOperation>(`.
4. The port's requester is private: `src/file-navigator/remote/port.ts:220` `private requester(): RemoteRequest {`.
5. The port is at the line limit (200 code lines today) and its web methods are three-line wrappers: `src/file-navigator/remote/port.ts:147` `webSearch(args: WebSearchCommand): Promise<string> {`.
6. The web tab runners pass a `remote` callback that receives the port: `src/web/search/tab-search.ts:10` `remote: (port, parsed) => port.webSearch(parsed),`.
7. The fetch runner does the same: `src/web/fetch/tab-fetch.ts:10` `remote: (port, parsed) => port.webFetch(parsed),`.
8. The shared runner types the callback's port and catches its rejection: `src/web/tab-run.ts:20` `remote: (port: RemoteFileSystemPort, parsed: P) => Promise<string>;`.

## Existing functionality

1. The path-free request helpers: `src/file-navigator/remote/port-reads.ts:128` `remoteWebSearch` and `src/file-navigator/remote/port-reads.ts:139` `remoteWebFetch`; the new module calls them.
2. Earlier extractions from the port that take the bound requester, the pattern to follow: `src/file-navigator/remote/port-git.ts:31` `export function remoteGitPull(request: RemoteRequest)` and `src/file-navigator/remote/port-moves.ts:19` `export async function remoteMove(`.
3. The remote-tab port lifecycle the web runners already use, unchanged here: `src/file-read/remote-tab-port.ts:21` `export async function withRemoteTabPort(`.

## Implementation steps

1. **Extract and migrate (one commit).** Add `src/file-navigator/remote/port-path-free.ts`; in `src/file-navigator/remote/port.ts` add `pathFree()`, remove `webSearch` and `webFetch`, and adjust the imports and the `requester()` comment; switch `src/web/search/tab-search.ts` and `src/web/fetch/tab-fetch.ts` to `port.pathFree()`; update the fakes in `src/web/search/tab-search.test.ts` and `src/web/fetch/tab-fetch.test.ts` and the calls in `src/file-navigator/remote/port.test.ts`. These land together because removing the port methods breaks the callers' typecheck until they switch. Build: `$janissary/scripts/run.mjs check-diff`, which must pass and leave the tree green.

## Tests

- `src/file-navigator/remote/port.test.ts`: the existing `webSearch` tests (sends exactly the five fields, rejects in flight on close with `ENDED_REASON`, rejects after disposal with `CLOSED_REASON` without sending) and `webFetch` tests (the same three, plus the long deadline and a far-side error reply), retargeted at `pathFree()` (requirement 1, preserved behaviors 4 to 6).
- `src/web/search/tab-search.test.ts` "searches on the remote machine for a remote tab" and "returns a remote rejection %j unchanged", with the `pathFree` fake (requirement 2, preserved behaviors 1 and 3).
- `src/web/fetch/tab-fetch.test.ts` "fetches on the remote machine for a remote tab" and "returns a remote rejection %j unchanged", with the `pathFree` fake (requirement 2, preserved behavior 2).
- Requirement 3 is checked by lint's `max-lines` in `check-diff`.

## Out of scope

- The `tts` operation and `speak` request (`tts-command-elevenlabs-11-remote-tts-operation.md`).
- Moving `remoteWebSearch` and `remoteWebFetch` out of `port-reads.ts`, or moving any other port method.
- Any change to the wire protocol, `REMOTE_PROTOCOL_VERSION`, or the far-side `web-search`/`web-fetch` operations.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. In a remote tab connected to a host with a web provider key, type `web search node.js permission model --results 3`. Expect up to three Markdown results, returned from the remote host, exactly as before. `Remote connection unavailable.` on a live connection, or a local-only result, is a failure.
3. In the same tab, type `web fetch https://example.com`. Expect the page's Markdown as before; a usage line, an error, or `Remote connection unavailable.` on a live connection is a failure.
