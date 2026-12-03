# Return typed outcomes from the web search and fetch runners

**Complexity: 5/10** — about 30 added lines in 2 runner modules, with 9 requirements and 14 test scenarios carrying the score (p=5.44).
Source plan: `./product/plans/complete/expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality.md`.
Depends on: none.

## Goal

Give the MCP layer a typed success-or-failure result from the existing web runners while leaving every current text-producing caller untouched. The MCP `web` tool needs to set its error flag from a runner's outcome rather than from the rendered text, and it needs the exact text the web commands already produce. This change creates that contract at the runner boundary so later work can consume it without changing typed commands, ACP, or remote file operations.

## Requirements

1. “Return the current result text.” The typed outcome carries the same rendered text the string runner returns today.
2. “A search with no matches is successful.” A valid search that keeps no results is a typed success whose text is `No results for "<query>".`
3. “Provider failures use ‘MCP’s error flag.’” A refusal line from provider resolution — an unknown provider, a provider that is not configured, no provider configured, an unsupported fetch format, or a stored disabled-provider line — is a typed failure carrying that same text.
4. “Provider failures use ‘MCP’s error flag.’” An attempt chain in which every attempt failed is a typed failure carrying the `formatFailures` text, so a caller can set `isError` without inspecting the string.
5. “A cancelled or disconnected MCP caller stops its own call.” Cancellation propagates through the existing signal path: the runner rethrows the abort rather than producing a typed outcome, both from the `deps.signal?.throwIfAborted()` checks and from the aborted attempt at `src/web/search/search.ts:60`, `if (outcome.kind === 'aborted') throw outcome.error;`, and `src/web/fetch/fetch.ts:84`.
6. “Both providers are available for public MCP fetch when configured, with guarded direct fallback in `auto` mode.” The typed fetch runner keeps the existing attempt order and fallback — hosted Tavily and TinyFish first, the tokenless `local` attempt as the direct fallback — so a caller may hand it a different `fetch` in its deps. The guarded transport comes from `expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality-2-public-fetch-destination-guard.md` and is not invented here.
7. “Fetch can work without provider credentials.” A fetch through the `local` attempt remains a typed success without any token, and the typed outcome does not add a credential requirement.
8. An empty page and an offset past the end are typed successes rather than failures, keeping the answer semantics in `product/specs/web-fetch.md:61`.
9. A redirect answer is a typed success rather than a failure, keeping the answer semantics in `product/specs/web-fetch.md:55`.

## Design decisions

- Change the return type of `runWebSearch` and `runWebFetch` to a typed outcome and derive the existing string entry points from it, so there is one provider loop and one rendering path. `src/web/search/search.ts:68`, `return runWebSearch(webProviderRegistry, request, deps);`, and `src/web/fetch/fetch.ts:92`, `return runWebFetch(webProviderRegistry, fetchCache, request, deps);`, are the only production call sites of the lower-level runners (assumptions 8 and 9).
- Name the two types `WebSearchOutcome` in `src/web/search/search.ts` and `WebFetchOutcome` in `src/web/fetch/fetch.ts`. Each is a two-member discriminated union on `kind` whose members both carry the rendered text in a `text` field: the success member's `kind` is `ok` and the failure member's `kind` is `failure`. Shape it like the existing text-carrying union member at `src/file-grep/path-target.ts:12`, `| { kind: 'failure'; text: string };`, with the `ok` member following `src/global-history.ts:11`, `| { kind: 'ok'; entries: HistoryEntry[] }`. Each runner module exports its own type from the file that defines it, so a later consumer imports it directly and no barrel or shared outcome module is added (`ai/guidelines/imports-and-barrel-files.md`).
- Classify each existing return path rather than inspecting text:

  - `src/web/search/search.ts:36`, `if (resolution.kind === 'line') return resolution.line;` — failure.
  - `src/web/search/search.ts:58`, `return renderSearch(outcome.results, request);` — success, including the no-results text.
  - `src/web/search/search.ts:60`, `if (outcome.kind === 'aborted') throw outcome.error;` — rethrow, unchanged.
  - `src/web/search/search.ts:64`, `return formatFailures(failures, WEB_SEARCH_FAILURE_HEADINGS);` — failure.
  - `src/web/fetch/fetch.ts:48`, `if (hit !== undefined) return renderFetched(hit, request.offset, request.maxChars);` — success.
  - `src/web/fetch/fetch.ts:50`, `if (resolution.kind === 'line') return resolution.line;` — failure.
  - `src/web/fetch/fetch.ts:78`, `return renderFetched(page, request.offset, request.maxChars);` — success.
  - `src/web/fetch/fetch.ts:82`, `return renderRedirect(outcome.url);` — success.
  - `src/web/fetch/fetch.ts:84`, `if (outcome.kind === 'aborted') throw outcome.error;` — rethrow, unchanged.
  - `src/web/fetch/fetch.ts:88`, `return formatFailures(failures, WEB_FETCH_FAILURE_HEADINGS);` — failure.

  Nothing else in either loop changes: the `deps.signal?.throwIfAborted()` checks, the per-attempt request and capability construction, the `reportDisabled` pass-through, and the cache write all stay as they are.
- Keep `webSearch`, `webFetch`, `webSearchProviderNames`, and `webFetchProviderNames` signatures and behavior unchanged; every file that imports them keeps working without edits. The two wrappers return the outcome's `text` and never branch on `kind`, so a failure line still prints exactly as it does today (assumption 10).
- The typed outcome distinguishes success from failure explicitly instead of parsing text; the error flag decision belongs to the MCP layer in a later subplan.
- A valid empty search, an empty or exhausted fetch slice, and a redirect-to-public answer are successes; a resolution refusal line and an exhausted provider chain are failures. This matches the existing answer-versus-failure split in the specs.
- Pass the caller's signal into the existing `WebSearchDeps.signal` / `WebFetchDeps.signal` field; do not add a parallel cancellation mechanism.
- Add no new module. `src/web/search/search.ts` is 69 lines and `src/web/fetch/fetch.ts` is 93 lines, so both stay far below the 200-line `max-lines` limit at `eslint.config.mjs:62`.

## Preserved behavior

1. Typed web commands append one result to the originating transcript, never zero or two. The existing test `runs the entry point and appends the input and output once` in `src/commands/web.test.ts` must keep passing.
2. The existing direct provider fetches a typed localhost URL over HTTP rather than refusing it or forcing an HTTPS upgrade. The existing test `keeps http for a localhost URL` in `src/web/providers/local.test.ts` must keep passing.
3. `webSearch` and `webFetch` still resolve to plain text, never to an outcome object a caller has to unwrap. The existing test `runs webSearch against the bundled registry without sending a request` in `src/web/search/search.test.ts` must keep passing.
4. ACP role sessions apply role grants to their web commands; an ungranted action is refused with `Command not allowed for role "<role>": <command>.` and never reaches a runner. The existing test `refuses a web fetch the role did not grant and a web search it did not grant` in `src/acp/tool-table.test.ts` must keep passing.
5. ACP role sessions apply effective command settings before the role check; a disabled or agent-inaccessible fetch is refused with `Command is disabled: web fetch.` and never reaches a runner. The existing test `refuses a disabled or agent-inaccessible web fetch before the role check` in `src/acp/tool-table.test.ts` must keep passing.

## Assumptions

1. Search output is a Markdown list with no header line. `product/specs/web-search.md:51`, “The output is a Markdown list with no header line.”
2. An empty search answer is success text, not an error. `product/specs/web-search.md:59`, “A successful search that kept no results prints `No results for \"<query>\".`”
3. An empty page and an offset past the end are answers, not failures. `product/specs/web-fetch.md:61`, “Both are answers, so `auto` does not fall back.”
4. A redirect to another host is an answer, not a failure. `product/specs/web-fetch.md:55`, “an answer rather than a failure, so `auto` does not fall back.”
5. A provider request error is already classified as a normal attempt failure. `src/web/providers/attempt-guards.ts:62`, `if (error instanceof ProviderRequestError)`.
6. The search runner already accepts an optional abort signal. `src/web/search/search.ts:14`, `signal?: AbortSignal;`.
7. The fetch runner already accepts an optional abort signal. `src/web/fetch/fetch.ts:17`, `signal?: AbortSignal;`.
8. Nothing outside `src/web/search/search.ts` calls `runWebSearch` in production. `src/web/search/search.ts:68`, `return runWebSearch(webProviderRegistry, request, deps);`, is its only production call site; every other caller is in `src/web/search/search.test.ts`.
9. Nothing outside `src/web/fetch/fetch.ts` calls `runWebFetch` in production. `src/web/fetch/fetch.ts:92`, `return runWebFetch(webProviderRegistry, fetchCache, request, deps);`, is its only production call site; every other caller is in `src/web/fetch/fetch.test.ts`.
10. Every string entry point must keep returning a string. `src/web/tab-run.ts:21`, `core: (parsed: P, deps: WebTabDeps) => Promise<string>;`, is the type satisfied by `src/web/search/tab-search.ts:11`, `core: webSearch`, and `src/web/fetch/tab-fetch.ts:11`, `core: webFetch`.
11. A search resolution line is always a refusal or a stored failure line, never an answer. `src/web/providers/search-resolution.ts:41`, `return { kind: 'line', line: 'Web search: no provider configured.' };`.
12. A fetch resolution line is always a refusal or a stored failure line, never an answer. `src/web/providers/fetch-resolution.ts:29`, `return { kind: 'line', line: 'Web fetch: no provider configured.' };`.
13. A provider that declares no token is configured without one. `src/web/providers/capabilities.ts:21`, `if (token === undefined) return true;`.

## Existing functionality

1. `src/web/search/search.ts:29`, `export async function runWebSearch(`, defines the provider loop this change converts to a typed outcome.
2. `src/web/fetch/fetch.ts:38`, `export async function runWebFetch(`, defines the fetch loop this change converts; its `cache: FetchCache` parameter stays as it is.
3. `src/web/search/search.ts:67`, `export function webSearch(`, is the string wrapper that unwraps the search outcome.
4. `src/web/fetch/fetch.ts:91`, `export function webFetch(`, is the string wrapper that unwraps the fetch outcome.
5. `src/web/search/search.ts:22`, `function renderSearch(`, produces the rendered list and the `No results for "<query>".` answer.
6. `src/web/search/render.ts:114`, `export function renderResults(`, renders the kept results; it returns an empty string for no results, which `renderSearch` never reaches.
7. `src/web/fetch/render.ts:35`, `export function renderFetched(`, produces the `Fetched <url> (<source>).` header with the `(empty page)` and past-the-end answers.
8. `src/web/fetch/render.ts:46`, `export function renderRedirect(`, produces the `Web fetch: redirected to <url>.` answer.
9. `src/web/providers/failure-lines.ts:15`, `export function formatFailures(`, produces the text a failure outcome carries.
10. `src/web/providers/failure-lines.ts:5` and `src/web/providers/failure-lines.ts:10`, `WEB_SEARCH_FAILURE_HEADINGS` and `WEB_FETCH_FAILURE_HEADINGS`, are the headings those failure lines use.
11. `src/web/providers/registry.ts:144`, `async function runAttempt(`, classifies each search attempt.
12. `src/web/providers/registry.ts:167`, `async function runFetchAttempt(`, classifies each fetch attempt.
13. `src/file-grep/path-target.ts:12`, `| { kind: 'failure'; text: string };`, is the existing shape for a text-carrying success-or-failure union.

## Implementation steps

1. In `src/web/search/search.ts`, add `WebSearchOutcome` beside `WebSearchDeps`, change `runWebSearch` to return it, and wrap each existing return as the classification in `Design decisions` states, keeping the provider loop, the signal checks, the `reportDisabled` pass-through, and the `renderSearch` call exactly as they are. Make `webSearch` return the outcome's `text` without branching on `kind`. In the same step, update every `runWebSearch(` call site in `src/web/search/search.test.ts` — 24 of them, including the `await expect(…).resolves.toBe(…)` forms — to read the outcome's `text`, and leave the `webSearch` wrapper assertions comparing plain strings. Build and verify with `$janissary/scripts/run.mjs check-diff`; the tree is green at this checkpoint only because those test updates land with the type change, since the tests read the runner's return value directly.
2. In `src/web/fetch/fetch.ts`, add `WebFetchOutcome` and change `runWebFetch` to return it, preserving the cache lookup, the cache write, `renderFetched`, `renderRedirect`, and `formatFailures`. Make `webFetch` return the outcome's `text`. In the same step, update every `runWebFetch(` call site in `src/web/fetch/fetch.test.ts` — 59 of them — to read the outcome's `text`. The assertions that compare two runner results with `toBe` (`expect(freshHit).toBe(hit)`, `expect(upperAuto).toBe(sameKey)`, `expect(upperTavily).toBe(tavilyFetch)`) must compare the two `text` fields instead, because each call returns a fresh outcome object. Leave the `webFetch` wrapper assertions comparing plain strings. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Add outcome-kind assertions to `src/web/search/search.test.ts` and `src/web/fetch/fetch.test.ts` beside the text assertions the first two steps produced, covering every case listed in `Tests`. Keep every existing text assertion and every string-wrapper test intact. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Steps 1 and 2 touch different modules and may land in either order; step 3 depends on both. Test files are exempt from `max-lines` at `eslint.config.mjs:114`, so the added assertions need no extraction. No other test file calls the lower-level runners, so `src/web/providers/default-registry.test.ts`, `src/web/tab-run.test.ts`, and the remote tests that mock `webSearch` and `webFetch` need no edit; they exercise the unchanged string wrappers.

## UI design

1. No user-visible surface changes in this subplan. The text carried by a typed outcome is byte-for-byte the text the web commands already print, including the Markdown search list and the `Fetched <final url> (<source>).` fetch header.
2. A blocked or failed provider keeps its existing text; no new message is introduced here.

## Tests

- `src/web/search/search.test.ts`: `kind` `ok` for results, `kind` `ok` for a valid empty search with `No results for "<query>".`, `kind` `failure` for a resolution refusal line and for an every-provider-failed chain, and a rethrown abort for cancellation, each asserted beside the unchanged text. Covers requirements 1, 2, 3, 4, and 5.
- `src/web/fetch/fetch.test.ts`: `kind` `ok` for a fetched page, for a cache hit, for an empty page, for a past-the-end offset, and for a redirect answer; `kind` `failure` for a resolution refusal line and for an exhausted attempt chain; a rethrown abort; and a tokenless `local` success. Covers requirements 1, 3, 4, 5, 6, 7, 8, and 9.

## Out of scope

No MCP tool, schema, registration, status line, startup sentence, destination policy, guarded transport, endpoint cache allocation, or remote wiring; no new module or shared outcome type; no change to provider selection rules; no change to the rendered text; no change to `src/web/tab-run.ts`, the remote file operations, ACP roles, or command settings; no batch fetch or structured search results.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Read `src/web/search/search.ts` and `src/web/fetch/fetch.ts` and confirm each lower-level runner returns its typed outcome while `webSearch` and `webFetch` still return plain text, and that no return in either loop builds a second rendering path. Then read `src/web/search/tab-search.ts`, `src/web/fetch/tab-fetch.ts`, `src/web/tab-run.ts`, `src/remote/serve-acp-loop.ts`, `src/remote/filesystem/web-search-operation.ts`, `src/remote/filesystem/web-fetch-operation.ts`, and `src/completion/web.ts` and confirm none of them imports an outcome type or changed its call. `src/commands/web.ts`, `src/web/tab-web.ts`, and `src/acp/run-prompt.ts` reach the runners only through `runWebInTab` and must be unchanged. A caller that now unwraps a result by hand, or a text difference in any existing web test, fails the check.

Start Janissary with one search provider configured and run `web search <query>` in a tab: the output must still be the Markdown list with no header line. Run `web search --provider <unconfigured name>` and confirm it still prints `Web search: provider "<name>" is not configured.`. Run `web fetch <url>` and confirm the `Fetched <final url> (<source>).` header and page slice, then `web fetch <url> --offset <n past the end>` and confirm the past-the-end answer. Any new wording, a missing line, or an error thrown where text used to print fails the check.
