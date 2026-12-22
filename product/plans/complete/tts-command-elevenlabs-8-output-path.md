# Add TTS output format inference, extension rule, confinement, and default file naming

**Complexity: 4/10** — 22 test scenarios, 5 requirements, ~70 added lines in one new module and 0 edited files (p=4.97)

## Goal

A `tts` clip is written either to a path the user names with `--output` or to a timestamped file under the workspace's `.janissary/tts/` directory. This subplan adds the module that decides the format, checks the `--output` name against it, confines `--output` to the workspace with the same check `file write` uses, and picks a free default name, so the core run in `tts-command-elevenlabs-9-core-run.md` only asks it for a target.

This is subplan 8 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-1-token-and-provider-contract.md` (`TtsFormat` in `src/tts/format.ts`) and `tts-command-elevenlabs-7-command-parser.md` (`TtsCommand` in `src/tts/command.ts`, whose `format` is absent when `--format` was not given). Both must have landed before this subplan's commit.

## Requirements

1. The format is `--format` when given. Without it, the format is `mp3` when `--output` ends in `.mp3`, matched case-insensitively, and otherwise `wav`, including when there is no `--output`. (Source requirement 17.)
2. `--output` must end in the format's extension, matched case-insensitively. With `--format` given, any other name gives `TTS: --output must name a .<format> file.`; without it, a name ending in neither `.wav` nor `.mp3` gives `TTS: --output must name a .wav or .mp3 file.`. Without `--output` there is no refusal. Neither refusal sends anything. (Source requirement 21.)
3. `--output <path>` resolves against the given workspace root and is confined to it: an absolute path (even one inside the root) or one resolving outside the root, lexically or through a symlinked directory, gives `Outside the workspace: <path>.`, with the path as typed. Missing parent directories are allowed; they are created by `tts-command-elevenlabs-9-core-run.md`. (Source requirement 20, confinement half.)
4. Without `--output`, the target is `<root>/.janissary/tts/tts-<YYYYMMDD-HHMMSS>.<format>`, with the timestamp in the host's local time. When that name already exists, `-2`, `-3`, and so on is inserted before the extension until the name is free. (Source requirement 19.)
5. `.janissary/tts/` is a keep-forever location: this subplan registers no clear, reap, or sweep for it. (Source requirement 25, code half; the spec half is in `tts-command-elevenlabs-13-typed-command-and-help.md`.)

## Design decisions

- `src/tts/output-path.ts` exports `TTS_OUTPUT_DIRECTORY = path.join('.janissary', 'tts')`, `ttsOutputFormat(command): TtsFormat` (requirement 1), `ttsOutputRefusal(command, format): string | undefined` (requirement 2, pure, no filesystem access), `resolveTtsOutput(root, output): { path: string } | { error: string }` (requirement 3), and `defaultTtsOutput(root, format, now): string` (requirement 4). These names, argument orders, and return shapes are what `tts-command-elevenlabs-9-core-run.md` consumes; do not change them. `command` is a `TtsCommand`; only its optional `format` and `output` are read.
- The extension check in both `ttsOutputFormat` and `ttsOutputRefusal` is a case-insensitive suffix test on the typed `--output` string, nothing more: `a.Wav` passes `--format wav`, a name that is only `.wav` (or `clips/.wav`) passes as a file named `.wav`, and a name ending in `/` (`clips.wav/`) fails the suffix test and gets the extension refusal. `tts-command-elevenlabs-9-core-run.md` calls `ttsOutputRefusal` before `resolveTtsOutput`, so the extension refusal wins over every confinement refusal.
- `resolveTtsOutput` reuses `resolveMutationTarget(root, output)` from `src/file-write/target.ts`, the check `file write`, `file edit`, and the editor save use, rather than the `file read` style `checkLexicalPath` the source plan's step 4 names, because this is a write: it adds the real-path containment of the nearest existing ancestor, the symlinked-leaf check, and the protected-path refusal on top of `checkLexicalPath`. See [Assumption 1](#assumptions) to [Assumption 6](#assumptions).
- On failure `resolveTtsOutput` returns `{ error: mutationFailureLine(reason, output) }` from `src/file-write/outcome.ts`, so the line is `<reason>: <typed path>.` with control characters escaped exactly as `file write` prints them. See [Assumption 7](#assumptions). The reasons it can produce are:
  - `Outside the workspace` — absolute path, `..` escape, a symlinked ancestor or leaf resolving outside the root.
  - `Secret file` — a secret name such as `.env.wav` (any final segment starting `.env.`).
  - `Protected file` — any segment `.janissary` or `.git`, matched case-folded, so `--output .janissary/tts/mine.wav` is refused; the default target covers that directory instead.
  - `Is a directory` — an existing directory at the target.
  - `Not a text file` — a dangling symlink at the leaf or at a missing ancestor whose target is inside the root, or a non-regular file at the leaf; the wording is `file write`'s and is kept unchanged.
  - The `fileOperationReason` strings for filesystem errors, such as `Filesystem error ENOTDIR; check the item and destination, then try again` for a parent that is a regular file, and `Permission denied; check file and folder permissions, then try again`.
  This subplan does not reword any of them.
- On success `resolveTtsOutput` returns `{ path: target.value.realPath }`. That path is absolute and canonical up to the nearest existing ancestor: the root and every existing directory are their `realpathSync.native` spelling, missing directories and the file name keep the typed spelling, and an existing symlinked leaf that resolves inside the root returns the link's real target. It is the path `Wrote …` prints, so on macOS, where the temp directory is a symlink, tests compare against `canonicalPath(root)` from `src/file-read/canonical.ts`, not the raw temp path. The rest of the `WriteTarget` (`exists`, `missingSegments`, `realRoot`) is dropped, and `createTargetParents` is not used here: this module creates nothing. See [Assumption 2](#assumptions) and [Assumption 3](#assumptions).
- `defaultTtsOutput(root, format, now)` builds `tts-<YYYYMMDD-HHMMSS>` from `now` (a `Date` the caller passes, so tests are deterministic) with local `getFullYear`, `getMonth() + 1`, `getDate`, `getHours`, `getMinutes`, and `getSeconds`, each zero-padded to two digits (four for the year). It probes `existsSync` for `tts-<stamp>.<format>`, then `tts-<stamp>-2.<format>`, `-3`, … with no upper bound, and returns the first free name as an absolute path under `path.join(root, TTS_OUTPUT_DIRECTORY)`, with `root` joined as given, not canonicalized. `existsSync` follows symlinks, so a name held by a directory or a live link is skipped and a dangling link counts as free; the core run's rename then replaces the dangling link itself, not its target.
- `defaultTtsOutput` creates no directory and writes nothing; `tts-command-elevenlabs-9-core-run.md` creates the directory after the audio is validated, so a failed run creates nothing. The race between two runs that probe the same name in the same second is accepted, because the later atomic rename only replaces a file the same user's run wrote in that second.
- The default target does not go through `resolveMutationTarget`, because `checkProtectedPath` refuses every path with a `.janissary` segment, so the shared check would refuse the default with `Protected file`. The default is a fixed path Janissary picks under its own state directory, not a typed path. `isSecretPath` does not match `.janissary/tts/…` names, so the secret check was never the obstacle. See [Assumption 4](#assumptions) and [Assumption 5](#assumptions).
- No entry is added to `STATE_DIRECTORY_ENTRIES` in `src/state/dirs.ts`. An entry needs an `init`, which would create the directory at boot only for the local project root. Durable `.janissary/` data outside that registry already exists: `.janissary/scripts/` and `.janissary/system-schedules.json`, per `product/specs/state-directory.md` "Neither path is part of the per-run clear registry". The per-directory reaper `reapFilesOlderThan` sweeps only the directories it is handed, and none is `.janissary/tts/`. See [Assumption 8](#assumptions).
- The module imports `TtsFormat` from `./format.js`, the `TtsCommand` type from `./command.js`, `resolveMutationTarget` from `../file-write/target.js`, and `mutationFailureLine` from `../file-write/outcome.js`. It uses `.js` relative imports, no barrel, and no re-export. It stays near 70 code lines, far under the 200-line limit.

## Preserved behavior

None found. This subplan adds a new module and only imports `resolveMutationTarget` and `mutationFailureLine`; it edits no existing file, so `file write` behavior is unchanged.

## Assumptions

1. `resolveMutationTarget` refuses a name ending in a separator, or whose last segment is `.` or `..`, with `Is a directory` before any other check: `src/file-write/target.ts:128` `if (namesDirectory(requested)) return failureResult('Is a directory');`.
2. `resolveMutationTarget` runs `checkLexicalPath`, then `checkProtectedPath` on the root-relative path, then canonicalizes the root and resolves below it: `src/file-write/target.ts:130` `const lexical = checkLexicalPath(root, requested) ?? checkProtectedPath(path.relative(root, resolved));`.
3. For a target with missing parent directories, `resolveBelowRoot` succeeds with the canonical existing ancestor joined with the missing segments and the file name, marked as not existing: `src/file-write/target.ts:109` `if (missingSegments.length > 0) return { ok: true, value: { ...base, realPath: lexicalDestination, exists: false } };`.
4. `checkProtectedPath` refuses any path containing a `.janissary` or `.git` segment, case-folded: `src/file-read/policy.ts:13` `const PROTECTED_SEGMENTS: ReadonlySet<string> = new Set(['.janissary', '.git']);`.
5. `isSecretPath` matches only a final `.env` or `.env.*` segment or a `SECRET_DENY_PATHS` run, none of which is under `.janissary/tts/`: `src/file-read/policy.ts:27` `if (last === '.env' || last.startsWith('.env.')) return true;`.
6. `checkLexicalPath` refuses every absolute path and every path resolving outside the root with `Outside the workspace`: `src/file-read/policy.ts:62` `if (path.isAbsolute(requested)) return 'Outside the workspace';`.
7. `mutationFailureLine` formats a reason and path as `<reason>: <path>.` through `displayPath`: `src/file-write/outcome.ts:23` `export function mutationFailureLine(reason: string, path: string): string {`.
8. The state-directory registry clears only entries that declare a `clear`: `src/state/dirs.ts:158` `entry.clear?.();`.

## Existing functionality

1. Write-target resolution and confinement shared by `file write`, `file edit`, and the editor save: `src/file-write/target.ts:127` `resolveMutationTarget`.
2. The `file write` refusal line formatter: `src/file-write/outcome.ts:23` `mutationFailureLine`.
3. The canonical-path helper tests compare against: `src/file-read/canonical.ts` `export const canonicalPath = realpathSync.native;`.
4. A `.janissary/` subdirectory joined from the project root, as the browser log does: `src/browser/browser-log.ts:13` `logDirectory = path.join(projectDirectory, '.janissary', 'browser-logs');`.

## Implementation steps

1. **Output paths.** Add `src/tts/output-path.ts` with the five exports above and `src/tts/output-path.test.ts`. No existing file changes. Build: `$janissary/scripts/run.mjs check-diff`, which must pass on this commit.

Example results (from tests):

```
--format mp3 --output clips/hi.wav   → TTS: --output must name a .mp3 file.
--output clips/hi.ogg                → TTS: --output must name a .wav or .mp3 file.
--output ../outside.wav              → Outside the workspace: ../outside.wav.
--output .janissary/tts/mine.wav     → Protected file: .janissary/tts/mine.wav.
--output deep/new/a.wav              → { path: <canonical root>/deep/new/a.wav }
(no --output, wav, 2026-12-21 14:30:05, name taken) → <root>/.janissary/tts/tts-20261221-143005-2.wav
```

## Tests

- `src/tts/output-path.test.ts`, with a temporary root from `mkdtempSync` removed after each test, and fixed dates built with the local-time `Date` constructor (`new Date(2026, 11, 21, 14, 30, 5)`) so the expected stamp does not depend on the host time zone:
  - `ttsOutputFormat`: `--format` wins over the extension; `.mp3` and `.MP3` give `mp3`; `.wav` and no `--output` give `wav`; `.ogg` without `--format` gives `wav` (requirement 1).
  - `ttsOutputRefusal`: `--format wav` with `a.mp3` and `--format mp3` with `a.WAV` give the `.<format>` line; `a.ogg` without `--format` gives the `.wav or .mp3` line; `a.Wav` with `--format wav` and no `--output` give `undefined` (requirement 2).
  - `resolveTtsOutput`: `../a.wav`, an absolute path inside the root, and a path through a symlinked directory pointing outside the root each give `Outside the workspace: <typed path>.`; `.janissary/tts/a.wav` gives `Protected file: .janissary/tts/a.wav.`; `deep/new/a.wav` returns `path.join(canonicalPath(root), 'deep', 'new', 'a.wav')` and creates no directory (assert `deep` is still absent) (requirement 3).
  - `defaultTtsOutput`: the plain name for `wav` and for `mp3`; `-2` and then `-3` when the earlier names exist; the `.janissary/tts/` directory is not created when it was absent (requirement 4).
  - `TTS_OUTPUT_DIRECTORY` equals `path.join('.janissary', 'tts')` (requirement 5).

## Out of scope

- Creating directories and writing the file (`tts-command-elevenlabs-9-core-run.md`).
- Choosing which root a tab, remote host, or MCP caller passes in (later subplans).
- The `state-directory.md` spec entry for `.janissary/tts/` (`tts-command-elevenlabs-13-typed-command-and-help.md`).
- Rewording any `file write` refusal reason.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/tts/output-path.ts` and confirm it calls no `mkdirSync`, `writeFileSync`, `atomicWriteFile`, or `createTargetParents`. Any of them there is a defect, because a failed run must leave nothing behind.
3. Grep `src/state/` for `tts` and confirm no match, so nothing registers a clear or reap for `.janissary/tts/`.

There is no command to exercise yet; the end-to-end check is in `tts-command-elevenlabs-13-typed-command-and-help.md`.
