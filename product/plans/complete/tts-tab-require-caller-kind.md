# Require the caller kind in the tab tts service so the agent --play refusal fails closed

**Complexity: 3/10** — ~3 changed lines in 1 production file, 7 requirements, 7 test scenarios (p=4.41)

## Goal

`runTtsInTab` in `src/tts/tab-tts.ts` refuses `--play` for an agent only when the caller passes `agent: true`. The options parameter defaults to `{}`, so a caller that leaves the flag out gets user rights, with no compile error and no failing test. No caller exists yet. The typed command (subplan 13) and the ACP caller (subplan 16) are planned against the optional flag, and any later caller could forget it. If an agent caller forgets it, the agent can queue audio playback on the user's machine. This fix makes the caller kind a required field, `caller: 'user' | 'agent'`, with no default for the options. The compiler then makes every caller choose a kind. At run time, any value other than `'user'` gets the agent refusal, so a caller that slips past the types still fails closed. The two ready plans that will call the service are updated to pass the new shape, so neither brings the optional flag back.

## Requirements

1. `runTtsInTab` takes a required fourth argument whose `caller` field is `'user'` or `'agent'`. Leaving out the argument, leaving out `caller`, passing only a `signal`, passing the old `agent` flag, or passing any other kind is a type error. (Backlog proposal: "change TtsTabOptions so the caller identity is required rather than an optional agent boolean, for example `{ caller: 'user' | 'agent'; signal?: AbortSignal }` with no default value for the options parameter of runTtsInTab".)
2. A `--play` line from an `'agent'` caller returns `TTS: --play is not available to agents.` in a local tab and in a remote tab. It opens no port, runs no synthesis, and queues nothing. (Backlog proposal: keep "refuses an agent --play in a local tab / a remote tab without sending anything" passing.)
3. A line without `--play` from an `'agent'` caller runs locally as usual. (Backlog proposal: keep "runs an agent line without --play locally as usual" passing.)
4. At run time, a `--play` line whose options carry no `'user'` caller kind (for example a JavaScript caller passing `{}`) gets the agent refusal and sends nothing. (Backlog entry: "make the tab tts service's agent --play refusal fail closed".)
5. A `--play` line from a `'user'` caller in a local tab still writes the clip and queues it. (Existing behavior; the typed command is a user caller, per the backlog proposal: "the typed command passing 'user'".)
6. The refusal order stays: parse error, then the agent refusal, then the remote-tab refusal, then routing. A malformed agent line carrying `--play` gets the usage text, not the agent refusal. (Backlog proposal: "Keep the refusal order unchanged".)
7. `product/plans/ready/tts-command-elevenlabs-13-typed-command-and-help.md` has the typed command pass `{ caller: 'user' }` and no signal. `product/plans/ready/tts-command-elevenlabs-16-acp-tts-tool.md` has the ACP caller pass `{ caller: 'agent', signal: request.abort.signal }`. Neither plan names the `agent` option. (Backlog proposal: "If any later plan in product/plans/ready/ names the agent option, update its wording to the new field".)

## Design decisions

- Change `TtsTabOptions` to `{ caller: 'user' | 'agent'; signal?: AbortSignal }` and drop the `= {}` default from `runTtsInTab`'s `options` parameter, as the proposal suggests (see [Assumption 1](#assumptions)).
- Test `options.caller !== 'user'` rather than the proposal's `options.caller === 'agent'`. Typed callers behave the same either way. The difference is an untyped or cast caller with no kind or an unknown kind: it gets the agent refusal instead of user rights. That is the fail-closed behavior the entry asks for (requirement 4).
- Pin the compile-time requirement with a new type test, `src/tts/tab-tts.test-d.ts`. It follows `src/harness/delegation/run.test-d.ts`: a never-called function holds `@ts-expect-error` calls, each with a one-line reason, and the plan specifies those directive comments. `*.test.ts` files are excluded from `tsc`, so a `@ts-expect-error` placed there would not be checked. `tsconfig.type-tests.json` checks `*.test-d.ts` (see [Assumption 4](#assumptions)).
- Make no change to `product/specs/`. `product/specs/tts.md` does not exist yet, and no user-visible behavior changes. A typed user line and an agent line act as before. Subplan 16 writes the agent refusal into the spec's Agent tool section (see [Assumption 5](#assumptions)).
- Edit only the two ready plans that call `runTtsInTab`. Subplan 18 says its executor does not call `runTtsInTab` (see [Assumption 6](#assumptions)). Completed plans are historical and stay unchanged.

## Preserved behavior

1. An agent `--play` is refused in a local tab and in a remote tab before anything is sent. Regression to prevent: the agent refusal stops firing, or fires after the remote port opens. Test: `src/tts/tab-tts.test.ts` "refuses an agent --play in %s tab without sending anything", updated to pass `{ caller: 'agent' }`.
2. An agent line without `--play` runs locally. Regression to prevent: the refusal widening to every agent line. Test: "runs an agent line without --play locally as usual", updated to pass `{ caller: 'agent' }`.
3. A user `--play` in a remote tab is still refused with the remote-tab line, without opening a port. Regression to prevent: the user caller skipping the remote refusal. Test: "refuses --play in a remote tab without opening a port or running locally", updated to pass `{ caller: 'user' }`.
4. A user `--play` in a local tab queues the unquoted clip path and returns only the `Wrote` line. Regression to prevent: the fail-closed check refusing a user. Test: "queues the written clip unquoted with --play and returns only the Wrote line", updated to pass `{ caller: 'user' }`.
5. The given signal reaches the local run. Regression to prevent: the options reshape losing `signal`. Test: "passes the given signal to the local run", updated to pass `{ caller: 'user', signal }`.

## Assumptions

1. The flag is optional and defaults off: `src/tts/tab-tts.ts:12` "export type TtsTabOptions = { signal?: AbortSignal; agent?: boolean };", `src/tts/tab-tts.ts:51` "options: TtsTabOptions = {},", and `src/tts/tab-tts.ts:55` "if (options.agent && parsed.play) return AGENT_PLAY_REFUSAL;".
2. The refusal order is `src/tts/tab-tts.ts:53` "const parsed = parseTts(input);", `:54` "if ('error' in parsed) return parsed.error;", `:55` the agent refusal, and `:57` "if (root === undefined && parsed.play) return REMOTE_PLAY_REFUSAL;".
3. At this commit the only caller is the test: `src/tts/tab-tts.test.ts:6` "import { runTtsInTab } from './tab-tts.js';". No other file under `src/` or `web/src/` names `runTtsInTab`.
4. `tsconfig.json:15` "\"exclude\": [\"src/**/*.test.*\", \"src/**/*.test-d.ts\"]" keeps test files out of the main typecheck. `tsconfig.type-tests.json` "\"include\": [\"src/**/*.test-d.ts\"]" checks type tests, and the `typecheck:diff` script in `package.json` runs it. `src/harness/delegation/run.test-d.ts` "// @ts-expect-error The launch boundary requires capabilities." is the existing pattern.
5. Subplan 16 owns the spec wording for the agent refusal: `product/plans/ready/tts-command-elevenlabs-16-acp-tts-tool.md:55` "`--play` is refused with `TTS: --play is not available to agents.` and nothing is sent."
6. Subplan 18 does not call the service: `product/plans/ready/tts-command-elevenlabs-18-mcp-local-tts-executor.md:28` "The executor does not call `runTtsInTab`".
7. The ready plans name the old shape here: plan 13 at lines 14, 16, 30, 107, and 109 ("passes no `options`", "`agent` is false", "exactly three arguments"); plan 16 at lines 9, 18, 38, 50, 168, and 197 ("`{ signal, agent }`", "`agent: true`", "the agent flag").

## Existing functionality

1. The agent and remote-tab refusals and the `AGENT_PLAY_REFUSAL` text in `src/tts/tab-tts.ts:14` "const AGENT_PLAY_REFUSAL = 'TTS: --play is not available to agents.';". These are reused unchanged.
2. The `localManagers` and `remoteManagers` fakes in `src/tts/tab-tts.test.ts:47` "function localManagers(tab?: FakeTab) {" and `:52` "function remoteManagers(): Managers {", reused for the new cases.
3. The type-test pattern in `src/harness/delegation/run.test-d.ts`, "// Never called: every assignment below must stay a type error, and @ts-expect-error pins that.".

## Implementation steps

1. In `src/tts/tab-tts.ts`, reshape `TtsTabOptions` to the required `caller` kind plus the optional `signal`. Remove the default from `runTtsInTab`'s `options`, and change the agent refusal to fire for any caller kind other than `'user'`. In the same step, update every call in `src/tts/tab-tts.test.ts` to pass a caller kind: `'user'` everywhere except the two agent cases, which pass `'agent'`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the new runtime cases to `src/tts/tab-tts.test.ts` and the new `src/tts/tab-tts.test-d.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Edit plans 13 and 16 so every mention of the call uses the new shape. In plan 13, the typed command passes `{ caller: 'user' }` with no signal, and its tests expect exactly `[managers, 'janus', 'tts text hi', { caller: 'user' }]`, including when the invocation carries a signal. In plan 16, the ACP branch passes `{ caller: 'agent', signal: request.abort.signal }`, and its dependency line, requirement 6, spec sentence, test expectation, and out-of-scope note name the `'agent'` caller kind. Build: `$janissary/scripts/run.mjs check-diff`.

Example, from an agent caller in a local tab:

```
tts text Hi --play
TTS: --play is not available to agents.
```

## Tests

- `src/tts/tab-tts.test.ts`: every existing case passes a caller kind. The two agent cases and the remote-refusal, play, and signal cases cover requirements 2, 3, and 5 and preserved behaviors 1 to 5.
- `src/tts/tab-tts.test.ts`: new "refuses --play when the options carry no caller kind at run time", for `{}` and for `{ caller: 'plugin' }`, each cast to `TtsTabOptions`, in a local tab. It expects the agent refusal and no `runTts`, `runPlay`, or port call (requirement 4). Under the old code `{}` would have written and queued the clip.
- `src/tts/tab-tts.test.ts`: new "returns the usage text, not the agent refusal, for a malformed agent --play line". An `'agent'` caller sends `tts speak --play` and gets `TTS_USAGE`, with no tab lookup (requirement 6).
- `src/tts/tab-tts.test-d.ts`: `@ts-expect-error` on a call with no options, one with only a `signal`, one with `{ agent: true }`, and an options value with `caller: 'plugin'` (requirement 1). Each expected error fails the typecheck if the type lets the call through again.
- The plan edits (requirement 7) change no code and are verified by reading.

## Out of scope

- Implementing the typed command, the ACP caller, or the MCP tool. Their plans only gain the new call shape.
- Sharing the web tab-routing skeleton with the tts tab service, which is the PR backlog's other entry.
- Writing `product/specs/tts.md`, which subplans 13 and 16 create and extend.
- Editing completed plans, including subplan 12 and the canonical feature plan, which record what was delivered at the time.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It must pass with the updated and new `src/tts/tab-tts.test.ts` cases and the new type test. To show that the tests bite, temporarily give the options a `= { caller: 'user' }` default and change the check to `options.caller === 'agent'`. The type-test typecheck should then fail on the unused `@ts-expect-error` for the no-options call, and both run-time fail-closed cases should fail. Undo the change afterwards. No caller registers `tts` yet, so there is no command to type in a running app. Read plans 13 and 16 and confirm that neither names `agent: true`, "the agent flag", or a three-argument call.
