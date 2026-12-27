# Pass command completion its sources as one named object
**Complexity: 3/10** — ~40 added lines, 3 production files, 4 requirements (p=4.85)

## Goal

Replace the thirteen positional parameters of `completeCommandLine` after `cwd` with a single named `CompletionSources` object, so a source cannot be supplied in the wrong slot and a new source does not add another position to count. This resolves the first item in `product/backlog/technical-debt.md` under `development`, which states complexity 3/10, and is a pure internal refactor with no user-visible behavior change.

## Requirements

1. `completeCommandLine(input, cursorOffset, cwd, sources = {})` takes its ten sources from one `CompletionSources` object defined in `src/completion/types.ts`, with optional fields `labels`, `connections`, `monitor`, `systemSchedule`, `files`, `modelsFor`, `policy`, `fileReadRoot`, `hostNames`, and `readDirectory`.
2. Every default the positional parameters have today is preserved when a field is omitted: empty `labels` and `connections`, `ALL_ENABLED_POLICY` for `policy`, and `readLocalDirectory` for `readDirectory`.
3. The one production caller, `complete` in `src/controller/completion.ts`, passes each source under its field name with the same value it passes today, in a single object argument.
4. Test calls that pass anything after `cwd` in `src/completion/index.test.ts`, `src/completion/file-grep.test.ts`, and `src/completion/files.test.ts` pass named fields instead, with their expectations unchanged; calls with three arguments, including all of `src/completion/tilde.test.ts`, stay as they are. The mocked-call assertions in `src/plugins/shell-capabilities.test.ts` are updated to the new shape because they pin the production call from `complete`.

## Design decisions

- Define `CompletionSources` in `src/completion/types.ts` beside `CompletionResult`, importing the field types `import type` from the modules that define them today, per the backlog item and the direct-import rule.
- Destructure the object in the function signature with the current defaults, and leave the chain of completers and its order untouched, per the backlog item.
- Update `src/plugins/shell-capabilities.test.ts` call-shape assertions although the backlog item does not name that file, because `complete` is its production path and the assertion breaks on the signature change alone; only the expected arguments change, not what the cases claim.

## Preserved behavior

1. Completion for tab targets, connections, monitor, system schedules, files, harness models, command policy, file-read roots, saved hosts, and directory listing continues with the same sources in the same completer order. Regression guarded against: a source attached to the wrong name silently offers the wrong candidates, or a dropped source loses a slot's candidates. Pinned by `src/completion/index.test.ts` cases covering labels, connections, system schedule, runscripts, harness models, policy, file-read roots, and saved hosts.
2. Three-argument calls behave exactly as before, including bare-`~` path completion. Regression guarded against: the new default object changes empty-input completion. Pinned by `src/completion/tilde.test.ts` and the three-argument calls throughout `src/completion/index.test.ts`.
3. The production wiring in `complete` supplies the answering tab's labels, connections, monitor data, system schedule, files, models, policy, read root, host names, and optional remote directory reader. Regression guarded against: `complete` misnames a field, so a remote tab lists local paths or a local tab loses its read root. Pinned by `src/controller/completion.test.ts` "completes a local shell from this machine's disk without asking the remote side" and "lists the typed sub-directory in the remote workspace", and by the `completeLine` cases in `src/plugins/shell-capabilities.test.ts`.

## Assumptions

1. The current signature and defaults are at `src/completion/index.ts:67` — `labels: string[] = []` through `readDirectory: DirectoryReader = readLocalDirectory`.
2. The current production call passes all ten sources positionally at `src/controller/completion.ts:53`, ending with the optional `readDirectory` parameter of `complete`.
3. The field types already exist at their owners: `MonitorCompletions` in `src/completion/handlers.ts:5`, `SystemScheduleCompletions` in `src/completion/system-schedule.ts:4`, `FilesCompletions` in `src/completion/files.ts:7`, `CompletionPolicy` in `src/completion/command-policy.ts:5`, and `DirectoryReader` in `src/completion/fs.ts:7`.

## Existing functionality

1. The defaults in the `completeCommandLine` parameter list at `src/completion/index.ts:71` are reused verbatim as destructuring defaults.
2. The completer chain at `src/completion/index.ts:85` already reads the sources by name in its body, so only argument arrival changes.
3. `readLocalDirectory` at `src/completion/fs.ts:9` remains the default directory reader.

## Implementation steps

1. Add `CompletionSources` to `src/completion/types.ts` with `import type` imports of the five existing field types and the ten optional fields named in Requirement 1. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Change `completeCommandLine` in `src/completion/index.ts` to `(input, cursorOffset, cwd, sources: CompletionSources = {})`, destructuring each field with its current default, and remove parameter-only imports that the destructured types no longer need directly. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Rewrite the call in `complete` in `src/controller/completion.ts` to pass one object with the ten named fields and the same values as today. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Convert every call passing anything after `cwd` in `src/completion/index.test.ts`, `src/completion/file-grep.test.ts`, and `src/completion/files.test.ts` to named fields, changing only arguments. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Update the two mocked `completeCommandLine` call assertions in `src/plugins/shell-capabilities.test.ts` to expect the three leading arguments plus one sources object carrying the same values. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No new test cases: this is a refactor whose preserved-behavior cases already pin every source slot, and the backlog item requires changing only arguments in the converted tests, not what they expect. The scenarios that must pass unedited in expectations are: labels and connections completion in `src/completion/index.test.ts`; system-schedule, runscript, and harness-model sources in the same file; `policy` and `fileReadRoot` in `src/completion/index.test.ts` and `src/completion/file-grep.test.ts`; the `files` source in `src/completion/files.test.ts`; `hostNames` in the saved-host group of `src/completion/index.test.ts`; and the production wiring, including the remote `readDirectory`, in `src/controller/completion.test.ts` and `src/plugins/shell-capabilities.test.ts`.

## Out of scope

- Any change to completer order, candidate text, or completion behavior.
- The `completeLine` and `completeLineAsync` plugin capabilities' own signatures.
- Reordering or editing any other backlog entry.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean, which covers lint, typecheck, and the tests of the changed paths. Manual check: grep for `completeCommandLine(` across `src/` and confirm every call passes at most a fourth argument that is a sources object, and that no call still passes `undefined` placeholders to reach a later source; a remaining positional placeholder is the visible failure.
