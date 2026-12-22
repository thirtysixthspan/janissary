# Share the local-versus-remote tab routing between the tts and web tab services

**Complexity: 4/10** — ~60 added lines in 2 edited files and 1 new module, 7 requirements, 4 test scenarios (p=5.05)

## Goal

`runTtsInTab` in `src/tts/tab-tts.ts` repeats the routing that `runWebSubcommandInTab` in `src/web/tab-run.ts` already owns: the local root lookup, the remote port call with its `errorText` catch, and the assembly of project tokens, `globalThis.fetch`, the signal, and a disabled-provider notice. The same contract lives in two copies, so a later change to how a tab routes a provider command could land in one and not the other. This fix moves that routing into one provider-neutral helper that both tab services call, keeping every tts-only step in `src/tts/tab-tts.ts`. Web search, web fetch, and tts behave exactly as before.

## Requirements

1. One helper owns the routing both tab services use: it looks up the tab's local root, sends a remote tab's command through the remote port and turns a rejection into its message, and otherwise runs the local callback with the tab's root and the assembled project tokens, `globalThis.fetch`, the caller's signal, and a disabled-provider reporter. (Backlog entry: "sharing the local-versus-remote routing and the provider run dependencies with the web commands".)
2. The helper takes the notice subject, so a local web command still posts `Web provider "<name>" disabled: <reason>.` and a local tts run still posts `TTS provider "<name>" disabled: <reason>.`. (Backlog proposal: "a subject for the disabled notice ('Web' or 'TTS')".)
3. The helper lets a caller refuse a remote tab's command before any port is opened, and a refused command opens no port and runs nothing locally. This carries the tts `TTS: --play is not available in a remote tab.` refusal, which needs the root lookup to have happened. (Backlog proposal: keep "the agent and remote-tab --play refusals before routing".)
4. `runWebSubcommandInTab` and `runTtsInTab` both call the helper and no longer call `localReadRoot`, `withRemoteTabPort`, `getProjectTokens`, `reportProviderDisabled`, or `errorText` themselves. (Backlog proposal: "Have runWebSubcommandInTab and runTtsInTab both call it".)
5. `runTtsInTab` keeps its check order: parse error, then the agent `--play` refusal, then the remote-tab `--play` refusal, then routing. It maps `speak`'s `{ text, ok }` to `text`, and queues the clip through `runPlay` only after an ok local outcome with `--play`. (Backlog proposal: "keeping the tts-only steps in src/tts/tab-tts.ts".)
6. The web core keeps its `(parsed, deps)` signature and receives no root. (Backlog proposal: "keep the web core's signature unchanged".)
7. A new direct test of the helper pins the subject wording, the root handed to the local callback, and the remote refusal hook both refusing and letting a command through. (Testing practices: a new shared module's contract is tested at its own layer.)

## Design decisions

- A new module `src/web/tab-route.ts` exports `ProviderTabDeps` (the `tokens`, `fetch`, optional `signal`, and optional `reportDisabled` shape that was `WebTabDeps`), `ProviderTabRoute<P>` (`subject`, `remoteOperation`, an optional `remoteRefusal(parsed)` returning a line or `undefined`, `remote(port, parsed)`, and `local(root, parsed, deps)`), and `routeProviderCommandInTab(managers, label, parsed, signal, route)`. It sits beside `src/web/tab-run.ts` and `src/web/disabled-notice.ts`, which tts already imports from, so the dependency direction does not change. See [Assumption 1](#assumptions), [Assumption 2](#assumptions), and [Assumption 3](#assumptions).
- The helper takes an already-parsed command rather than an input line, because tts refuses an agent `--play` after parsing and before the root lookup; each service keeps its own parse. See [Assumption 4](#assumptions).
- `remoteRefusal` runs only for a remote tab, after the root lookup and before `withRemoteTabPort`, which is exactly where tts's remote `--play` refusal sits today. A tts-only check in a shared hook is preferred over a second `localReadRoot` call in `runTtsInTab`. See [Assumption 4](#assumptions).
- The helper passes `route.subject` to `reportProviderDisabled` explicitly; the web runner passes `'Web'`, the parameter's default, so the web wording is unchanged. See [Assumption 3](#assumptions).
- `WebTabDeps` moves to `src/web/tab-route.ts` as `ProviderTabDeps`, with no alias or re-export left in `src/web/tab-run.ts`, per the direct-import rule. `WebTabSpec.core` is typed `(parsed, deps: ProviderTabDeps)`, and `src/web/tab-run.test.ts` updates its type import and the one annotation that names it. `webSearch` and `webFetch` take their own `WebSearchDeps` and `WebFetchDeps` and are untouched. See [Assumption 5](#assumptions).
- `runWebSubcommandInTab` keeps its exported signature; it parses, returns the usage error, and hands the parsed command to the helper with a `local` callback that ignores the root and calls `spec.core(parsed, deps)`.
- `runTtsInTab` keeps its exported signature and `TtsTabOptions`. `speakRemotely` and `speakLocally` are replaced by one module-private function that builds the tts route for a managers and label pair: subject `'TTS'`, operation `'tts'`, the remote `--play` refusal, a remote callback returning `speak`'s `text`, and a local callback that runs `runTts(root, parsed, deps)` and then playback.
- No spec or help change: no user-visible behavior changes, and `product/specs/tts.md` does not exist yet.
- Ready plan 18 (`tts-command-elevenlabs-18-mcp-local-tts-executor.md`) cites `src/web/tab-run.ts:35` and says its remote branch catches a rejection "as `runWebSubcommandInTab` does". That routing now lives in `routeProviderCommandInTab`, so its text is updated to name the helper and its new location; its behavior is not implemented here. Plans 13 and 16 name only `runTtsInTab`, whose name and signature stay, so they are unchanged.

## Preserved behavior

1. A remote web search runs on the remote machine. Regression to prevent: the shared helper running a remote tab's command locally or not through the remote port. Test: `src/web/search/tab-search.test.ts` "searches on the remote machine for a remote tab".
2. A local web search that disables a provider posts the web notice once. Regression to prevent: the helper posting a subject other than `Web` for web commands. Test: `src/web/search/tab-search.test.ts` "posts one notification when a local search disables a provider".
3. The notice wording defaults to `Web`. Regression to prevent: the subject parameter changing. Test: `src/web/disabled-notice.test.ts` "returns a callback that posts the disabled-provider notice".
4. A remote rejection prints its message unchanged. Regression to prevent: the moved `errorText` catch letting a rejection escape. Test: `src/web/tab-run.test.ts` "returns a remote rejection message unchanged".
5. A local core rejection propagates. Regression to prevent: the helper catching a local rejection. Test: `src/web/tab-run.test.ts` "propagates a local core rejection unchanged".
6. A remote tab's tts `--play` is refused before any port opens. Regression to prevent: the refusal moving after the port opens. Test: `src/tts/tab-tts.test.ts` "refuses --play in a remote tab without opening a port or running locally".
7. An agent `--play` is refused before the tab is routed. Regression to prevent: the agent refusal moving into or after the helper. Test: `src/tts/tab-tts.test.ts` "refuses an agent --play in %s tab without sending anything".
8. A local tts run gets the tab's root, tokens, fetch, and signal, and posts the TTS notice. Regression to prevent: the wrong root or missing deps reaching `runTts`. Tests: `src/tts/tab-tts.test.ts` "runs locally for a local tab with %s" and "posts one TTS notification when a local run disables a provider".
9. Playback follows only an ok local outcome with `--play`. Regression to prevent: playback lost or run after a failure. Test: `src/tts/tab-tts.test.ts` "queues the written clip unquoted with --play and returns only the Wrote line".

## Assumptions

1. The web runner does the routing: `src/web/tab-run.ts:33` `const root = localReadRoot(managers, label);`, line 35 `return withRemoteTabPort(managers, label, spec.remoteOperation, async (port) => {`, line 39 `return errorText(error);`, and line 47 `reportDisabled: reportProviderDisabled(managers, label),`.
2. The tts service repeats it: `src/tts/tab-tts.ts:19` `return withRemoteTabPort(managers, label, 'tts', async (port) => {`, line 24 `return errorText(error);`, and line 40 `reportDisabled: reportProviderDisabled(managers, label, 'TTS'),`.
3. The notice subject defaults to `Web`: `src/web/disabled-notice.ts:7` `subject = 'Web',`.
4. The tts check order: `src/tts/tab-tts.ts:55` `if (options.caller !== 'user' && parsed.play) return AGENT_PLAY_REFUSAL;`, line 56 `const root = localReadRoot(managers, label);`, line 57 `if (root === undefined && parsed.play) return REMOTE_PLAY_REFUSAL;`.
5. `WebTabDeps` is named only in `src/web/tab-run.ts:10` `export type WebTabDeps = {` and `src/web/tab-run.test.ts:3` `import type { WebTabDeps, WebTabSpec } from './tab-run.js';`; the cores take their own types, `src/web/search/search.ts:76` `deps: WebSearchDeps,` and `src/web/fetch/fetch.ts:102` `deps: WebFetchDeps,`.
6. The local root lookup returns `undefined` for a remote tab: `src/file-read/tab-read.ts:8` `export function localReadRoot(managers: Managers, label: string): string | undefined {`.

## Existing functionality

1. The local-or-remote runner whose body becomes the helper: `src/web/tab-run.ts:24` `export async function runWebSubcommandInTab<P extends object>(`.
2. The remote port wrapper that returns the unavailable line and disposes the port: `src/file-read/remote-tab-port.ts:21` `export async function withRemoteTabPort(`.
3. The subject-aware notice reporter: `src/web/disabled-notice.ts:4` `export function reportProviderDisabled(`.

## Implementation steps

1. Add `src/web/tab-route.ts` with `ProviderTabDeps`, `ProviderTabRoute<P>`, and `routeProviderCommandInTab`, moving the routing body out of `runWebSubcommandInTab`. Rewrite `runWebSubcommandInTab` in `src/web/tab-run.ts` to parse and then call the helper with subject `'Web'`, dropping `WebTabDeps` and the imports it no longer uses, and update `src/web/tab-run.test.ts` to import `ProviderTabDeps` from `./tab-route.js`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Rewrite `runTtsInTab` in `src/tts/tab-tts.ts` to keep its parse and agent refusal and then call the helper with the tts route, replacing `speakRemotely` and `speakLocally`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add `src/web/tab-route.test.ts` and update ready plan 18's routing citations. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/web/tab-route.test.ts` (new), mocking `../file-read/tab-read.js`, `../file-read/remote-tab-port.js`, `../project/tokens.js`, and `../notifications/index.js` as `src/web/tab-run.test.ts` does:
  - A local tab runs `local` with the root, project tokens, `globalThis.fetch`, and the signal, and its reporter posts `<subject> provider "<name>" disabled: <reason>.` with the route's subject (requirements 1, 2).
  - A remote tab whose `remoteRefusal` returns a line resolves to that line without opening a port or running `local` (requirement 3).
  - A remote tab whose `remoteRefusal` returns `undefined` runs `remote` through `withRemoteTabPort` with the route's operation (requirement 3).
  - A local tab never calls `remoteRefusal` (requirement 3).
- Existing `src/web/tab-run.test.ts`, `src/web/search/tab-search.test.ts`, `src/web/fetch/tab-fetch.test.ts`, `src/tts/tab-tts.test.ts`, `src/tts/tab-tts.test-d.ts`, and `src/web/disabled-notice.test.ts` keep passing, with only `src/web/tab-run.test.ts`'s type import and annotation changed (requirements 4, 5, 6).

## Out of scope

- Any behavior change to web search, web fetch, or tts, including remote cancellation.
- Implementing ready plans 13, 16, or 18; plan 18 gets only a text update.
- Making the MCP executor of plan 18 call the new helper.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/web/tab-run.ts` and `src/tts/tab-tts.ts` and confirm neither imports `localReadRoot`, `withRemoteTabPort`, `getProjectTokens`, `reportProviderDisabled`, or `errorText`; a match in either shows the routing is still duplicated.
