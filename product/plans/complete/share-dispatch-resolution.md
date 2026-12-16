# Share command dispatch resolution and refusal
**Complexity: 2/10** — about 39 added lines in the manager and helper, verified against five existing dispatch contracts (p=3.85).

## Goal

Keep typed-line and captured-output dispatch on the same resolution and disabled-command policy so both recognize and refuse the same input.

## Requirements

1. Give typed and captured dispatch the “one resolution-and-refusal step” requested by the backlog entry. Keep their response and transcript behavior at their respective entry points.

## Design decisions

- Add a command-internal `resolveDispatch` function that returns the resolution and any refusal. Its own module keeps the manager within the file length limit. Keep output writing and capture in the two callers.
- Use exhaustive switches for the resolution variants so a future kind requires a decision in each caller.
- Keep the executor guard because callers can execute a known command directly.

## Preserved behavior

1. Typed dispatch refuses before the command runs and appends its message. `refuses a disabled command before its effects and records the refusal` guards against any execution or missing transcript line.
2. Captured dispatch returns an unclaimed result for shell and unknown lines. `leaves forced shell and unknown lines undispatched for plugin callers` guards against consuming lines that belong to a plugin.
3. The Hosts row receives a refused SSH result without transcript output. `returns a disabled-command refusal without recording it in the hosts tab` guards against appending to the Hosts tab.
4. Structured and core responses keep their shapes and timing. `preserves the ordinary output and structured-result contracts` guards against flattened or duplicated output.
5. Direct command execution remains guarded. `refuses direct executeCommand callers before their effects` guards against bypassing policy through the executor.

## Assumptions

1. `src/resolve.ts:8` defines the four input resolution variants. Shell dispatch is an application variant before the captured caller checks for `!`.

## Existing functionality

1. `src/command/resolve-in-tab.ts` owns `resolveInTab` and its availability check.
2. `src/native-commands/dispatch-policy.ts:20` owns `refuseDisabledCommand` and emits the notification when it refuses.

## Implementation steps

1. Extract `resolveDispatch` into `src/command/dispatch-resolution.ts`, call it from `run` and `dispatchLine`, and make the switches exhaustive over `Resolution`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Run the existing `src/command/manager.test.ts` policy, typed dispatch, capture, and Hosts row tests before and after the refactor.

## Out of scope

Command recognition rules, refusal wording, capture timeouts, structured results, and notification policy.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Exercise a typed disabled `help` command and a captured one, and check both for `Command is disabled: help.`. Execute the existing forced shell and Hosts SSH tests to check the capture exceptions.
