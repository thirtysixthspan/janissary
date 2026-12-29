# Break the play and remote attach import cycles
**Complexity: 3/10** — 5 files, 1 requirement, 6 scenarios (p=4.46)

## Goal

Let playback and session-state requests load independently of the commands that call them.

## Requirements

1. Remove the “two small import cycles” by separating the parser and the session-state exchange from their callers.

## Design decisions

- Keep the parser and its usage line together.
- Move the complete request lifecycle with its deadline. Keep attach results in the resume module.

## Preserved behavior

1. A target with spaces must stay intact. Keep “takes everything after the keyword as the target”.
2. An empty answer must remain distinct from an unanswered peer. Keep “keeps an empty answer distinct from no answer”.
3. An entry that terminates must release a pending request immediately. Keep “releases its waiter when the entry is terminated”.

## Assumptions

1. src/remote/resume.ts:97 sets “SESSION_STATE_TIMEOUT_MS” to 30 seconds.
2. src/sessions/attach.test.ts:14 mocks “askSessionState” by module path.

## Existing functionality

1. src/commands/play.ts:10 defines “parsePlay” and its caller already handles the returned error.
2. src/remote/resume.ts:111 defines “askSessionState” with a waiter on the remote entry.

## Implementation steps

1. Move parsePlay and PLAY_USAGE into src/play/parse.ts. Point src/play/run.ts and src/commands/play.test.ts at the parser. Run $janissary/scripts/run.mjs check-diff.
2. Move askSessionState, answerSessionState, cancelSessionState and SESSION_STATE_TIMEOUT_MS into src/remote/session-state.ts. Update remote attach, entry-factory, sessions attach and their tests. Keep the remote entry import type-only. Run $janissary/scripts/run.mjs check-diff.

## Tests

1. Run src/commands/play.test.ts and src/play/run.test.ts for paths and missing targets.
2. Run src/remote/resume.test.ts, src/remote/attach.test.ts, src/sessions/attach.test.ts and src/sessions/shell-roundtrip.test.ts for responses, deadlines, cancellation and mocked requests.

## Out of scope

Changes to the wire protocol, timeout or playback behavior.

## Verification

Run $janissary/scripts/run.mjs check-diff. Inspect the imports in the playback runner and remote attach module. A runtime import of the play command or resume module would restore a cycle.
