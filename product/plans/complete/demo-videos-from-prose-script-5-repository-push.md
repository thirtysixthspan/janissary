# Commit and push waiting narration and captions with demo-video push

**Complexity: 5/10** — ~140 added production lines across 2 existing files, 7 requirements and 8 test scenarios (p=5.41)

Source plan: `./product/plans/complete/demo-videos-from-prose-script.md`. This is subplan 5 of 12; it depends on `demo-videos-from-prose-script-3-repository-pull.md` (the `demos/` clone, its credential setup, and the temp waiting locations), `demo-videos-from-prose-script-4-narration-plan.md` (the hash names of the clips the current script uses), and through them `demo-videos-from-prose-script-2-script-check.md`. It adds the `push` subcommand to the entry point.

## Goal

Move generated files that wait in `temp/` into the `demos/` clone in one commit and push, so the demo repository holds the narration and captions the build produced — before recording for narration, and after assembly for captions — and a failed push leaves the clone exactly as it found it.

## Requirements

1. New clips are committed and pushed to the demo repository before recording. (user answer: "Before recording"; this subplan performs it once subplan 4 has listed and the agent has made the missing clips)
2. Only waiting clips the current script uses are copied, landing at `<name>/narration/<hash>.mp3` ("captions, narration and images are commits under `<name>/`"; the source plan commissions `push` to copy "the waiting clips the current script uses"). A waiting clip no script uses is not copied and stays in `temp/`.
3. A waiting captions file is copied to `<name>/captions.vtt` (source requirement 38), and its absence is not an error: the pre-recording push runs before assembly produces captions, so clips alone still commit and push.
4. `push` makes at most one commit, containing only the files it copied under `demos/<name>/`, with a Conventional Commits subject naming the demo and what kind of file it contains (decided in Design decisions).
5. When nothing copied differs from the committed files, `push` makes no commit and no push, reports nothing to push, and exits zero. (the source plan: "`push` … does nothing when nothing changed")
6. A failed push leaves the clone at the commit it started from, clean, with `push`'s own commit gone, and leaves the waiting files in `temp/` intact, so clips already paid for are never lost with a reset; `push` exits non-zero.
7. `push` refuses before copying anything when the clone is not clean or a clip the current script needs is in neither `temp/` nor the committed narration directory: nothing is copied or committed, and both sides are left untouched. (source requirement 7's refusal, rechecked here because `push`'s own reset must never discard foreign uncommitted work)

## Design decisions

- Generated files wait in `temp/` until `push` commits them: narration clips wait in `temp/demos/<name>/narration/` and assembly (subplan 8) writes captions to `temp/demos/<name>/captions.vtt`. `push` copies them into `demos/` — it never moves or deletes a waiting file, on success or failure — so a run that dies before `push` never leaves `demos/` with uncommitted files that would block the next run (subplan 3's refusal), and a later run can reuse or push the same waiting files again.
- Which clips to copy comes from subplan 4, never from listing `temp/`: `push` takes the ordered, de-duplicated `<hash>.mp3` names subplan 4's narration module enumerates for the current script (holds already split by subplan 2), and copies a waiting file only for a name on that list. `push` recomputes no hash of its own. It adds or updates files under `<name>/`; it never deletes a committed file, so narration no current script uses stays in the repository (Out of scope) and its waiting copy stays in `temp/`.
- All refusals happen in a preflight, before anything is copied: the `demos/` clone must exist and be clean (subplan 3's clean-clone check in the same module, rechecked here without fetching — fetching and updating stay `pull`'s job), and every enumerated clip must be present either waiting in `temp/demos/<name>/narration/` or committed at `demos/<name>/narration/<hash>.mp3`. A clip in neither place, or a dirty clone, fails the preflight under requirement 7. Captions are not part of the preflight: `temp/demos/<name>/captions.vtt` is copied when present and silently skipped when absent, which is the normal pre-recording push.
- Only the copied destinations are staged, each by its explicit path under `demos/<name>/` (each copied `<name>/narration/<hash>.mp3`, plus `<name>/captions.vtt` when copied) — never a whole-tree add. The staged diff decides everything next: empty means requirement 5 (no commit, no push); non-empty means exactly one commit whose subject is `chore(<name>): add narration`, `chore(<name>): add captions`, or `chore(<name>): add narration and captions`, chosen by which kinds of files the staged diff contains.
- The commit is pushed once, plainly, with no force and no retry. If that push fails, `push` runs `git reset --hard` to the starting-commit SHA it recorded at preflight, inside the `demos/` clone only: that drops the just-made commit, removes the copied files it had added, and restores any copied file it had overwritten, leaving the clone clean at its starting commit; a copied file left untracked by an earlier copy failure is removed as part of the same restoration, so the clone is exactly as found. The reset can only ever discard `push`'s own copies, because the preflight required a clean clone. `temp/` is outside the clone and the reset never touches it, so the waiting files survive intact for a rerun.
- The `demos/` clone's local credential configuration set up by subplan 3 is what signs this push; `push` sets no credential configuration of its own and prints no token.
- Because captions are produced by subplan 8 after this subplan lands, `push`'s captions arm is exercised first against a waiting `captions.vtt` fixture placed at the temp path; subplan 8 needs no change here, only to write that path.

## Preserved behavior

None found

## Assumptions

1. Waiting narration clips live at `temp/demos/<name>/narration/`: `demo-videos-from-prose-script.md:94` "`tts` writes clips to `temp/demos/<name>/narration/`".
2. Waiting captions live at `temp/demos/<name>/captions.vtt`: `demo-videos-from-prose-script.md:94` "`assemble` writes captions to `temp/demos/<name>/captions.vtt`".
3. The clone's credential setup that `push` relies on already exists as a pattern: `src/workspace/index.ts:200` `['config', '--local', '--replace-all', 'credential.helper', '']` and `src/workspace/index.ts:201` `['config', '--local', '--add', 'credential.helper', '!gh auth git-credential']`, applied to the `demos/` clone by subplan 3.
4. In the build sequence nothing commits into `demos/` between `pull` and `push`, so the clone `push` starts from is the clean, fully pushed one `pull` left; `push` rechecks cleanliness (requirement 7) but does not fetch or re-run `pull`'s access and tool checks.

## Existing functionality

1. `scripts/git-fixture.mjs:39` `createRepo` makes the scratch repository for push tests, and `scripts/pr-rebase.test.mjs:16` `git(root, ['init', '--quiet', '--bare', '--initial-branch=master', remote])` is the local bare-remote pattern beside it: a scratch clone whose `origin` is that bare remote, so tests can read whether the push landed and what the new commit contains.
2. `src/workspace/index.ts:200` `['config', '--local', '--replace-all', 'credential.helper', '']` and `:201` `['config', '--local', '--add', 'credential.helper', '!gh auth git-credential']` are the credential setup subplan 3 applies to the `demos/` clone and this push reuses unchanged.
3. `scripts/git-fixture.mjs:23` `git(cwd, args)` runs git as an argument array through `execFileSync('git', args, …)` (`:24`), the pattern for `push`'s git calls in subplan 3's module: argument arrays only, never a shell string, and only Node built-ins plus sibling modules, as every shipped script here already requires.

## Implementation steps

1. Extend `scripts/demo-video/repository.mjs` beside `pull`, reusing that module's argument-array git runner and clean-clone check (no new module, no shell strings, Node built-ins and sibling imports only), with the exported push operation behind `push <name>`. In order: take the current script's clip names from subplan 4's narration module over the script as subplan 2 parses it; preflight (clone present and clean, every enumerated clip waiting in `temp/demos/<name>/narration/` or already committed under `demos/<name>/narration/`) and record the clone's starting-commit SHA; copy each waiting enumerated clip to `demos/<name>/narration/<hash>.mp3` and a waiting `temp/demos/<name>/captions.vtt` to `demos/<name>/captions.vtt` (absent captions skipped, never an error); stage only those copied destination paths; if the staged diff is empty, report nothing to push and stop; otherwise make the one commit with the subject Design decisions assign to the staged kinds and push it once, plainly, with no force; on push failure run `git reset --hard` to the recorded starting SHA inside `demos/` (removing any copied destination the reset leaves untracked, per Design decisions) and fail, with `temp/` untouched throughout. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Wire `push <name>` into `scripts/demo-video.mjs` beside `pull` and `narration` through the shared demo-loading preamble (`loadParsedDemo`, as `check` and `narration` use it): validate `<name>` by subplan 2's demo-name rule (a path or any other invalid name exits non-zero naming the problem, touching nothing), take the current script's ordered clip file names from subplan 4's `planNarration` records, dispatch to step 1's operation with those names, and print its outcome lines. Registering the handler extends the entry point's usage and available-subcommand lists, so the dispatch-list expectations in `scripts/demo-video.test.mjs` gain `push` (the `check`, `pull` and `narration` behaviour itself is unchanged apart from dispatch); the CLI-level push scenarios — shared-preamble parity lines and a successful push through the runner — are added there, and `product/specs/demo-videos.md` gains the pushing section. Build command: `$janissary/scripts/run.mjs check-diff`.

Step 1 is green alone: its tests in `scripts/demo-video/repository.test.mjs` import the operation directly against fixture clones and a fixture waiting `captions.vtt`, before any wiring exists. Step 2 only dispatches and adds a CLI-level run of the same scenarios.

## UI design

1. **Command output.** On a commit, `push` prints one short plain line per pushed file path under `<name>/`. When nothing changed it prints the single line `nothing to push` and exits zero. On any failure it prints one problem line and exits non-zero — naming the missing clip file name, the dirty clone, or the failed push — and a failed push adds that the waiting files remain in `temp/demos/<name>/`. It never prints a token.

## Tests

- `scripts/demo-video/repository.test.mjs` (push half), against `createRepo` clones with a local bare `origin` (Existing functionality 1) and the fixture's fixed test identity, so commits need no host git configuration: an in-use waiting clip with no captions waiting is committed at `<name>/narration/<hash>.mp3` and pushed to the bare remote, the commit containing only that path with the narration-only subject (requirements 1, 3, 4); an unused waiting clip beside it is not copied, is absent from the commit, and remains in `temp/` (requirement 2); a fixture waiting `captions.vtt` (placed before subplan 8 exists) is committed at `<name>/captions.vtt` and pushed, with the captions-only subject when no clip changed (requirements 3, 4); a new clip and new captions waiting together land in one commit with the combined subject (requirement 4); a second run whose waiting files are identical to the committed ones makes no commit and no push and reports `nothing to push` (requirement 5); with the clone's `origin` repointed at a missing local path so the push fails, the clone is back at its starting commit and clean, the bare remote is unchanged, the waiting files are still in `temp/`, and the operation fails (requirement 6); a clip the current script needs that is in neither `temp/` nor the committed narration directory refuses the push before anything is copied (requirement 7); a clone left dirty refuses the push with the dirty file, the clone, and `temp/` all untouched (requirement 7).
- `scripts/demo-video.test.mjs` (entry cases, spawning the subcommand through the runner): `push` prints the same unknown-demo, missing-script, parser-problem and passageless lines as `check` and `narration` through the shared preamble; a successful push prints one line per pushed file, lands only the in-use clip despite an unused waiting clip beside it, and a rerun prints `nothing to push` with the bare remote unchanged (requirements 1, 2, 5); the usage and available-subcommand lists gain `push`.

## Out of scope

- Producing the clips (subplan 4 lists, the agent's `tts` calls make them) and the captions file (subplan 8).
- Removing narration no script uses from the demo repository or from `temp/` (source plan Out of scope); uncopied waiting files simply stay in `temp/`.
- Fetching or updating the clone and setting its credentials (subplan 3's `pull`), and retrying or force-pushing a failed push: a failed push is rerun by hand once its cause is fixed.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Against a scratch demo repository with a bare remote: place one in-use and one unused MP3 in `temp/demos/<name>/narration/` and a `captions.vtt` in `temp/demos/<name>/`, run `./scripts/run.mjs demo-video push <name>`, and inspect the bare remote's new commit: expect only the in-use clip and the captions, under `<name>/`, with the combined subject, and the unused MP3 still only in `temp/`. Run it again: expect `nothing to push` and no new commit on the bare remote. The change is incomplete if the unused clip is committed, if a second commit appears, or if any waiting file has been moved rather than copied.
3. Still in the scratch clone, place a new in-use clip in `temp/`, repoint `origin` at a missing local path, and run `push` again: expect a non-zero exit naming the failed push and the files remaining in `temp/demos/<name>/`, the clone back at its pre-push commit and clean, and the new clip still waiting in `temp/`. The change is incomplete if the clone keeps the failed commit or the waiting clip is gone.
