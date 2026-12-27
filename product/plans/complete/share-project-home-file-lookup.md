# Share the project-then-home file lookup between the roles and command settings readers

**Complexity: 6/10** — ~110 added lines, 3 production files, 8 requirements, 15 scenarios (p=5.81)

## Goal

`readRolesFile` in `src/plugins/roles/roles-file.ts` and `readCommandSettings` in `src/native-commands/settings-file.ts` each write out the same fallback loop: build the list of existing files with the project's first, try each one, remember the first problem and the last broken path, and add `showing the <source> ... file` to the message when they fall back. Extract that loop once as `readProjectOrHomeFile` in `src/plugins/files.ts`, beside `readJsonConfigFile`, and rewrite both readers on top of it. Each reader keeps its own message wording and its own handling of the outcome — roles keeps creation of its default file, the `create: false` option, and partly damaged files; command settings keeps `homeRestrictionsLifted` — so nothing a user sees changes, but a fix to the shared precedence and reporting rules now lands in one place.

## Requirements

1. The shared lookup tries the project file first and the home file second, considering only files that exist: `readProjectOrHomeFile` in `src/plugins/files.ts` takes the root, the home directory, the file name, and a function that reads one path, and returns the first candidate that reads successfully with its value, its path, and its source (`project` or `home`).
2. When an earlier candidate fails and a later one succeeds, the chosen result carries the first problem encountered as the problem from the skipped file, so the caller can name the file that broke.
3. When every existing file fails, the result says so distinctly from no file existing, carrying the first problem and the path of the last file tried that broke.
4. When no file exists, the result says so with both the project path and the home path, and the per-path reader is never called.
5. Roles keeps its wording and policies on top of the shared lookup: a fallback reads `showing the <source> roles file`, defaults after broken files read `showing default roles`, a partly damaged chosen file keeps its dropped-count problem and `unusablePath`, neither file existing honors `create: false` and otherwise creates the home file with the defaults, and a failed creation reads `roles.json could not be created at <home path>`.
6. Command settings keeps its wording and policies on top of the shared lookup: a fallback reads `showing the <source> commands file`, defaults after broken files read `showing default commands`, no file existing answers enabled defaults at the home path without creating one, and a chosen project file still reports the home restrictions it lifts through `homeRestrictionsLifted`.
7. The hosts reader, which reports a problem for every file it reads, and the launcher reader, which prefers the home file, are left unchanged.
8. `src/plugins/roles/roles-file.test.ts`, `src/native-commands/manager.test.ts`, and `src/native-commands/overridden.test.ts` pass unedited, and direct cases for the new function are added to `src/plugins/files.test.ts`.

## Design decisions

- Put `readProjectOrHomeFile` in `src/plugins/files.ts` beside `readJsonConfigFile`, because that is the host file module the plugin import rules allow a plugin to reach, and `src/native-commands/settings-file.ts` already imports `readJsonConfigFile` from it.
- Type the per-path reader as returning `{ ok: true; value: T }` or `{ ok: false; problem: string }`, and the lookup as a `kind`-discriminated result — `chosen` (value, path, source, and the skipped file's problem when one was skipped), `none` (project and home paths), or `broken` (first problem and last broken path) — so the no-file and every-file-broken outcomes stay separate results the callers can treat differently, which roles depends on not to write its defaults over a damaged file.
- Keep each caller's fallback sentence in the caller, applied only when the chosen result carries a skipped problem: roles builds `showing the <source> roles file` and command settings builds `showing the <source> commands file`, each from the first problem the shared lookup remembered.
- Let roles' per-path reader keep returning its whole `RolesRead` as the value, including the partly damaged case with its own problem and `unusablePath`; when a skipped problem exists the roles caller overwrites that problem with the fallback sentence exactly as today, leaving `unusablePath` on the file now in effect.
- Let command settings' per-path reader return the decoded values as the value; the malformed flag the current per-path reader carries is dropped, since no caller reads it.
- Carry both paths on the `none` outcome and keep today's roles creation-failure result on top of it unchanged, including the project path it answers with today when neither file exists and creating the home file fails; command settings' no-file result keeps answering at the home path.
- Add one explanatory comment above `readProjectOrHomeFile` in the style of `readJsonConfigFile`'s: project first, only existing files tried, first problem remembered, last broken path reported, and the fallback policy left to each caller.
- Change no spec, help, or user documentation: `product/specs/roles.md` and `product/specs/application-commands.md` already describe this fallback behavior and its sentences, and the refactor changes none of them.

## Preserved behavior

1. A broken project roles file falls back to a whole home file, naming the project file in the problem and leaving the home file editable with no `unusablePath`. Negative assertion: the problem must name the broken project file, not the home file now on screen, and the home file must stay editable. Pinned by `src/plugins/roles/roles-file.test.ts` “falls back along the chain and names the file that broke”, which must pass unedited.
2. When both roles files are broken, the defaults are shown with the first (project) problem, the home path as the last broken path, and `unusablePath` set. Negative assertion: the reported problem must be the project file's, not the home file's later one. Pinned by the same “falls back along the chain and names the file that broke” case, which must pass unedited.
3. A partly damaged home roles file that a broken project file fell back to keeps its dropped-count problem replaced by the fallback sentence and its own path as `unusablePath`. Negative assertion: the fallback must not overwrite `unusablePath` onto the skipped project file. Pinned by `src/plugins/roles/roles-file.test.ts` “leaves the file that took over editable, naming only the damaged file unusable”, which must pass unedited.
4. With neither roles file present, `create: false` answers the defaults in memory at the home path with nothing written, and the default creation writes the home file holding the defaults. Negative assertion: no file may appear under `create: false`. Pinned by “answers the default roles without writing a file when asked not to create one” and “creates the home file with the default roles when neither file exists” in `src/plugins/roles/roles-file.test.ts`, which must pass unedited.
5. A broken project commands file falls back to the home file with `showing the home commands file`, the home file stays editable, and the problem stays in the snapshot after an edit. Negative assertion: the published problem must keep naming the broken project file after the edit succeeds. Pinned by `src/native-commands/manager.test.ts` “falls back from an unreadable project JSON file to home without making home read-only” and “keeps the fallback problem in the snapshot published after an edit”, which must pass unedited.
6. When both commands files are unusable, enabled defaults are answered at the home path with the first (project) problem and `showing default commands`. Negative assertion: a damaged file must never be answered as if no file existed. Pinned by `src/native-commands/manager.test.ts` “falls back to defaults and names the bad file when both files are unusable”, which must pass unedited.
7. A valid project commands file that lifts a home restriction still names the lifted commands, and an unusable or absent home file reports nothing. Negative assertion: a broken home file must not produce an overridden note. Pinned by `src/native-commands/overridden.test.ts` “names a home disable and a home agent denial that an empty project file lifts” and “reports nothing without a home file, with an unusable home file, or when home is the source”, which must pass unedited.

## Assumptions

1. The loop to share is `src/plugins/roles/roles-file.ts:122` — `if (existsSync(projectPath)) candidates.push({ path: projectPath, source: 'project' });` — through the fallback return at line 135, with `broken ??= attempt.problem` at line 130 remembering only the first problem.
2. The command settings copy is `src/native-commands/settings-file.ts:43` with the same candidate building, `problem ??= read.problem` at line 51, and the `showing the ${candidate.source} commands file` sentence at line 59.
3. The roles creation-failure result today answers at the initialized `src/plugins/roles/roles-file.ts:126` — `let brokenPath = projectPath;` — through the return at lines 145–152, which is why the `none` outcome carries the project path as well as the home path.
4. `src/plugins/files.ts:103` settles the placement: “this is the one host file module the plugin import boundary admits to a concrete plugin”, said of `readJsonConfigFile` at line 106, beside which the new function goes.
5. The hosts reader must not join the shared lookup because `src/plugins/hosts/hosts-file.ts:94` `readHostsFile` collects a problem for every file it consults via `collectProblems`, unlike the first-problem-only loops being shared.
6. The launcher reader must not join because `src/plugins/launcher/commands-file.ts:56` `resolveSource` checks the home file before the project file, the opposite precedence.

## Existing functionality

1. `readJsonConfigFile` in `src/plugins/files.ts:106` — the read-and-decode core both per-path readers already call; the new function sits beside it and the per-path readers are unchanged in how they decode.
2. `readAt` in `src/plugins/roles/roles-file.ts:86` — the per-path reader whose attempt shape changes to the shared one, carrying its whole `RolesRead` (including the partly damaged case) as the value.
3. `readAt` in `src/native-commands/settings-file.ts:13` and `homeRestrictionsLifted` at line 21 — the per-path reader and the home-restriction recomputation, adapted to the shared attempt shape and called only when the chosen source is the project file.
4. `readHostsFile` in `src/plugins/hosts/hosts-file.ts:94` and `readLauncherFile` in `src/plugins/launcher/commands-file.ts:144` — the two readers that keep their own lookup, proving their different precedence and reporting stay out of the shared function.

## Implementation steps

1. In `src/plugins/files.ts`, add `existsSync` to the `node:fs` import and add the `ProjectOrHomeSource`, `ProjectOrHomeAttempt<T>`, and `ProjectOrHomeResult<T>` types plus `readProjectOrHomeFile(root, home, fileName, readOne)` with its explanatory comment: build the project and home paths under `.janissary`, try existing candidates project-first, remember the first problem and the last broken path, and answer `chosen`, `none`, or `broken` as designed. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/plugins/roles/roles-file.ts`, adapt `readAt` to the shared attempt shape returning its `RolesRead` as the value, rewrite `readRolesFile` on `readProjectOrHomeFile` keeping the fallback sentence, the broken-file defaults, the `create: false` and creation outcomes, and the creation-failure wording exactly as today, and drop the `existsSync` import if it is now unused. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `src/native-commands/settings-file.ts`, adapt `readAt` to return the decoded values as the shared attempt value, update `homeRestrictionsLifted` to the new shape, and rewrite `readCommandSettings` on `readProjectOrHomeFile` keeping the fallback sentence, the overridden computation for a chosen project file, the broken-file defaults, and the no-file defaults at the home path. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Add the direct cases for `readProjectOrHomeFile` named under Tests to `src/plugins/files.test.ts`, leaving the three pinned suites unedited. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/plugins/files.test.ts`, new direct cases for `readProjectOrHomeFile` against real directories under a temporary root and home, with a recording per-path reader: both files exist and read — the project value is chosen with the project path and source, and the home file is never consulted (requirement 1); only the home file exists — the home value is chosen with the home source (requirement 1); the project file fails and the home file reads — the home value is chosen carrying the project failure as the skipped problem, with calls in project-then-home order (requirement 2); both files fail — the result is `broken` with the first problem and the home path as the last broken path (requirement 3); only the home file exists and fails — the result is `broken` with the home problem at the home path (requirements 1, 3); neither file exists — the result is `none` with both paths and the reader is never called (requirement 4).
- `src/plugins/roles/roles-file.test.ts`, `src/native-commands/manager.test.ts`, and `src/native-commands/overridden.test.ts` pass unedited, pinning paths, sentences, creation, partly damaged handling, and the overridden note through both rewritten readers (requirements 5, 6, 8; preserved behavior 1–7).
- No other test file changes: the hosts and launcher suites keep passing against their untouched readers (requirement 7).

## Out of scope

- `src/plugins/hosts/hosts-file.ts` and `src/plugins/launcher/commands-file.ts`, whose reporting and precedence differ from the shared loop, per assumptions 5 and 6.
- Any change to message wording, paths, sources, or editability in either reader, and any fix to outcomes neither reader's tests pin beyond keeping today's result.
- Changes to `product/specs/`, `help/`, or `documentation/user-documentation/`: the behavior and its sentences are unchanged and already described there.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) after each step and at the end. Expect exit 0 with lint, typecheck, the new `src/plugins/files.test.ts` cases, and the roles, native-command settings, and overridden suites green.
2. Confirm by reading the diff that only `src/plugins/files.ts`, `src/plugins/roles/roles-file.ts`, `src/native-commands/settings-file.ts`, and `src/plugins/files.test.ts` changed in production and test code, that the three pinned suites are untouched, and that every fallback and defaults sentence is byte-for-byte the one it replaced. The edit is incomplete if the hosts or launcher reader moved, if a partly damaged roles file loses its `unusablePath`, or if the no-file outcome can no longer be told from every-file-broken.
3. Manual check: no live-instance pass is needed for a pure refactor whose rendered outcome — the problem line and the file in effect in the Roles and Commands tabs — the pinned roles and settings suites already assert end to end; the direct cases above pin the shared lookup's own outcomes at the narrowest layer.
