# Share the tts agent --play refusal and the workspace provider dependencies

**Complexity: 4/10** — 7 requirements, 4 edited files, ~28 added lines (p=5.01)

## Goal

The workspace tts runner added for remote-hosted loops and subagents copies two rules that already live elsewhere: the `TTS: --play is not available to agents.` refusal that the tab tts service declares, and the tokens-fetch-signal-reporter dependency object, defaults and all, that the workspace web runner builds. A later rewording or a new provider dependency would then land in one copy only, and an agent would get different text or defaults from a subagent than from a local tab while each copy's test kept passing. This repair keeps one definition of each, with no change to behavior or output text, as the pull request backlog entry asks: "Share the agent --play refusal and the workspace provider dependencies with the modules that already define them, removing the technical debt the new workspace tts runner adds by copying both."

## Requirements

1. The agent `--play` refusal text is defined once and both the tab tts service and the workspace tts runner answer with it, byte-identical to `TTS: --play is not available to agents.` ("Export the agent refusal once … and import it in both `src/tts/tab-tts.ts` and `src/tts/workspace-run.ts`, deleting each private `AGENT_PLAY_REFUSAL`").
2. One exported function builds the workspace provider dependencies from a signal and the optional tokens, fetch, and reporter, and both `runWorkspaceWebCommand` and the workspace tts runner call it ("extract the dependency object … into one small exported function … and have both runners call it").
3. That builder defaults tokens to the project tokens and fetch to the host fetch when they are absent ("`tokens ?? getProjectTokens()`, `fetch ?? globalThis.fetch`").
4. That builder always carries the given signal, including an absent one, and forwards the given tokens, fetch, and reporter unchanged.
5. That builder leaves the `reportDisabled` key out entirely when no reporter is given ("Keep the 'no reportDisabled key when absent' behavior exactly").
6. The builder is typed against `ProviderTabDeps` from `src/web/tab-route.ts`, and the workspace tts runner's options reuse the builder's options type instead of restating its three fields ("typed against `ProviderTabDeps` … let `TtsWorkspaceOptions` reuse the same options type").
7. A new colocated test pins requirements 3 to 5 at the builder itself.

## Design decisions

- Export the refusal as `TTS_AGENT_PLAY_REFUSAL` from `src/tts/command.ts` beside `TTS_USAGE`. Both callers already import `parseTts` from that module, so the workspace runner never loads the tab service and its managers. See [Assumption 1](#assumptions) and [Assumption 2](#assumptions).
- Put the builder in a new module, `src/web/workspace-deps.ts`, exporting `ProviderWorkspaceOptions` and `providerWorkspaceDeps(signal, options)`. It imports only `getProjectTokens` and a type-only `ProviderTabDeps` from `./tab-route.js`. A value import of `src/web/tab-route.ts` from the workspace runners would load managers, tab reads, and the remote tab port, which risks closing a module cycle like the one `src/remote/filesystem/tts-operation.ts` avoids with a dynamic import. See [Assumption 5](#assumptions).
- `ProviderWorkspaceOptions` is the optional form of the `tokens`, `fetch`, and `reportDisabled` fields of `ProviderTabDeps`, so the workspace and tab paths share one dependency shape. See [Assumption 4](#assumptions).
- Delete `TtsWorkspaceOptions` and type `runWorkspaceTtsCommand`'s options as `ProviderWorkspaceOptions`. No other module or ready plan names `TtsWorkspaceOptions`. See [Assumption 3](#assumptions).
- `WorkspaceCommandOptions` in `src/acp/workspace-runner.ts` becomes `ProviderWorkspaceOptions` plus its own `reportTtsDisabled` field. The tts branch keeps passing exactly `{ tokens, fetch, reportDisabled: options.reportTtsDisabled }`, so the web reporter never reaches a tts line.
- `routeProviderCommandInTab` in `src/web/tab-route.ts` stays as it is: it always supplies a reporter and never takes injected tokens or fetch, so it is outside this entry's two copies.

## Preserved behavior

1. A workspace tts line carrying `--play` answers `TTS: --play is not available to agents.` and runs no provider; the regression is a changed refusal string or a provider call. Pinned by "refuses --play without running a provider" in `src/tts/workspace-run.test.ts`.
2. An agent caller of the tab tts service gets the same refusal before any routing; the regression is a different string or a routed call. Pinned by the agent `--play` cases in `src/tts/tab-tts.test.ts` that expect `'TTS: --play is not available to agents.'`.
3. The workspace tts runner with no options hands `runTts` exactly `{ tokens, fetch: globalThis.fetch, signal: undefined }` with no `reportDisabled` key; the regression is a `reportDisabled: undefined` key or a missing default. Pinned by "defaults to the project tokens and the host fetch with no reporter key" in `src/tts/workspace-run.test.ts`.
4. The workspace tts runner forwards the given tokens, fetch, signal, and reporter to `runTts`; the regression is a dropped or substituted dependency. Pinned by "runs the parsed line in the directory with the given dependencies and returns the ok text" in `src/tts/workspace-run.test.ts`.
5. A workspace web search forwards the exact signal and injected dependencies without reading project tokens; the regression is a defaulted token read or a lost reporter. Pinned by "normalizes search and forwards the exact signal and injected dependencies" in `src/acp/workspace-runner.test.ts`.
6. A workspace web fetch with no options uses the project tokens and host fetch; the regression is a missing default. Pinned by "uses the host fetch and cached project tokens for fetch without options" in `src/acp/workspace-runner.test.ts`.
7. A workspace tts line receives the tts reporter and never the web reporter; the regression is the web reporter reaching tts. Pinned by "normalizes a tts line and forwards the signal, dependencies, and the tts reporter" and "never hands the web reporter to a tts line" in `src/acp/workspace-runner.test.ts`.
8. Subagent and remote-hosted loops keep wiring their reporters as before. Pinned by `src/subagent/attempt-host.test.ts` and `src/remote/serve-acp-loop.test.ts`.
9. The help page still quotes the refusal. Pinned by the tts help test in `src/commands.test.ts` that expects `'TTS: --play is not available to agents.'`.

## Assumptions

1. The tab service declares its own copy: `src/tts/tab-tts.ts:11` `const AGENT_PLAY_REFUSAL = 'TTS: --play is not available to agents.';`.
2. The workspace runner declares a second copy: `src/tts/workspace-run.ts:11` `const AGENT_PLAY_REFUSAL = 'TTS: --play is not available to agents.';`, and both files import from `./command.js` (`src/tts/tab-tts.ts:2` `import { parseTts } from './command.js';`).
3. The workspace tts options restate three fields: `src/tts/workspace-run.ts:5` `export type TtsWorkspaceOptions = {`, used only in that file.
4. The tab dependency shape: `src/web/tab-route.ts:10` `export type ProviderTabDeps = {` with `tokens`, `fetch`, optional `signal`, and optional `reportDisabled`.
5. `src/web/tab-route.ts:1` imports `Managers`, and `src/web/tab-route.ts:4` imports `withRemoteTabPort`, so a value import of it pulls in the tab and remote machinery.
6. `tsconfig.json` sets `strict` without `exactOptionalPropertyTypes`, so an optional field accepts an explicit `undefined`.

## Existing functionality

1. The web copy of the builder: `src/acp/workspace-runner.ts:37` `const deps = {` with `tokens: options.tokens ?? getProjectTokens()`, reused by moving it into `providerWorkspaceDeps`.
2. The tts copy: `src/tts/workspace-run.ts:26` `const outcome = await runTts(dir, parsed, {`, replaced by a call to the builder.
3. The usage constants already shared from the parser module: `src/tts/command.ts:27` `export const TTS_USAGE`, beside which the refusal joins.
4. `ProviderTabDeps` is already accepted by `runTts` and by the web cores through `src/tts/tab-tts.ts:24` `local: async (root, parsed, deps) =>` and `src/web/tab-run.ts:10` `core: (parsed: P, deps: ProviderTabDeps) => Promise<string>;`.

## Implementation steps

1. Export `TTS_AGENT_PLAY_REFUSAL` from `src/tts/command.ts` beside `TTS_USAGE`, import it in `src/tts/tab-tts.ts` and `src/tts/workspace-run.ts`, and delete both private `AGENT_PLAY_REFUSAL` constants. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `src/web/workspace-deps.ts` with `ProviderWorkspaceOptions` and `providerWorkspaceDeps(signal, options)` returning `ProviderTabDeps`, moving the body of the web runner's `deps` object there. Call it from `runWorkspaceWebCommand` in `src/acp/workspace-runner.ts`, make `WorkspaceCommandOptions` extend `ProviderWorkspaceOptions` with `reportTtsDisabled`, and drop the now-unused `getProjectTokens` and `ProjectTokens` imports there. In `src/tts/workspace-run.ts`, delete `TtsWorkspaceOptions`, type the options as `ProviderWorkspaceOptions`, and pass `providerWorkspaceDeps(signal, options)` to `runTts`. Run `$janissary/scripts/run.mjs check-diff`.
3. Add `src/web/workspace-deps.test.ts` as described under Tests. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/web/workspace-deps.test.ts` (new), mocking nothing but spying on `getProjectTokens` in `../project/tokens.js`:
  - Requirements 3 and 5: with empty options and no signal, the result strictly equals `{ tokens, fetch: globalThis.fetch, signal: undefined }` with the spied tokens and has no `reportDisabled` key.
  - Requirements 4 and 5: with given tokens, fetch, reporter, and signal, the result strictly equals those four values and the project tokens are not read.
  - Requirement 5: an explicitly `undefined` reporter still leaves the key out.
- Requirements 1, 2, and 6 are pinned by the unchanged tests in Preserved behavior, which assert the literal refusal and the exact forwarded dependencies on both runners.

## Out of scope

- `routeProviderCommandInTab`'s own dependency object in `src/web/tab-route.ts`, which always supplies a reporter and takes no injected values.
- `src/remote/filesystem/tts-operation.ts`, which builds `{ tokens, fetch }` for the far side through its dynamic import.
- The remote-tab refusal `TTS: --play is not available in a remote tab.`, which has one definition.
- The second pull-request backlog entry, about the ungranted fenced tts block wording.
- Specs and help: no behavior or text changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint (including `import-x/no-cycle`), typecheck, and the related tests pass. Then run `npx vitest run src/tts/workspace-run.test.ts src/tts/tab-tts.test.ts src/acp/workspace-runner.test.ts src/subagent/attempt-host.test.ts src/remote/serve-acp-loop.test.ts src/web/workspace-deps.test.ts src/commands.test.ts` and confirm every test passes; a failure in the refusal or dependency assertions shows the sharing changed behavior. Finally run `git grep -n "not available to agents" -- src` and confirm the literal appears in `src/tts/command.ts` and only in tests elsewhere.
