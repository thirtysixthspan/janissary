# Fix nine minor demo-video findings across description, parser, assembly and ordering

**Complexity: 4/10** — ~25 added production lines in 2 files, 9 requirements and 7 test scenarios (p=5.16)

## Goal

Resolve the one recorded grouped pull-request backlog entry for PR 2733: correct the pull-request description where it omits or misstates check, pull, screenshots and Edge-14 behaviour, fix the three code defects it proves (truncated escaped-`>` angle destinations, unflattened underscore emphasis, and empty/dot frame names passing take validation), and add the missing parser-plus-passageless ordering case. The description of a demo build must not promise a clean pass that link or executable rejections then stop, must not claim a fresh pull proves write access before cloning, and must name anchored evidence for its no-web-UI claim.

## Requirements

1. The pull-request description mentions that `check` also rejects a link destination that is missing or outside the demo directory and an executable script in the demo directory outside its top-level `data` directory, naming `checkFiles` in `scripts/demo-video/files.mjs` and its link and executable problem lines after the parser problems.
2. The pull-request description no longer claims write access is proved before cloning or updating in both branches: for an existing clone the read and dry-run write checks run before fetching, while a fresh clone is cloned and its credentials persisted before the dry-run write check, so a no-write-access fresh pull leaves the shallow clone in place, pinned by `leaves a fresh clone in place when the dry-run push has no write access` in `scripts/demo-video/repository.test.mjs`.
3. The pull-request description mentions that pull keeps the local `demos/` clone out of the containing repository's git view through `ensureDemosIgnored` in `scripts/demo-video/repository.mjs`, which writes the anchored relative `demos` line to the containing worktree's info/exclude file when it is not already ignored and not tracked, and that this repository also ignores `demos/` for git and lint.
4. The Screenshots section of the pull-request description anchors its no-visible-web-UI-effect claim to named code paths and changed areas rather than a generic list, naming the demo-video scripts, the record-demo task, the `demos` config setting and its spawn environment (`withJanissaryHome`), and stating the changed paths lie under `scripts/`, `ai/tasks/`, `src/` config and sandbox, product specs and plans, and top-level config files, with no `web/` path among them.
5. Edge case 14 in the pull-request description cites the hyphen-name test that pins `demos/-abc/script.md: no such file`, `applies the shared demo loading refusals to a name starting with a hyphen` in `scripts/demo-video.test.mjs`, instead of the following clean-demo narration-planning test.
6. An angle-bracket destination containing `\>` is collected whole and resolved to the literal `>`: `[x](<data/a\>b.md>)` collects `data/a>b.md` and a following link on the same line is still collected, in one left-to-right escape pass with bare destinations.
7. Underscore emphasis flattens to its plain contents in spoken passage text and in flattened link text (`_gently_` to `gently`, `__boldly__` to `boldly`), while an underscore between word characters inside a word such as `snake_case_file.md` keeps its underscores, and an escaped underscore or a code-spanned underscore stays literal.
8. `assemble` refuses a take whose frame file is empty, `.` or `..` with `temp/demos/<name>/take.json: frame <n> is not a frame file name` before resolving clips, writing captions or concat output, encoding, or deleting any frame.
9. A `check` case whose script is both parser-problematic and passageless prints the parser problem first, then `script.md:1: no spoken passage`, then any link problems, then any executable problems, pinned through the runner in `scripts/demo-video.test.mjs`.

## Design decisions

- Correct only the named description paragraphs (the shared-loading and pull paragraphs, Behavior examples if needed, Screenshots, and How-to-verify step 14), preserving every other paragraph of the pull-request body exactly and leaving change-set statistics and the title untouched.
- Apply the description corrections only after the code commit is pushed, writing the revised body to `./temp/pr-body.md` and applying it with `gh pr edit` against the recorded pull-request URL.
- Fix the angle destination in `parseDestination` in `scripts/demo-video/script.mjs` by finding the first unescaped `>` in one left-to-right pass that skips a backslash-escaped punctuation character, then resolving escapes over the slice; `parseLinkAt` already finds the link end the same way.
- Flatten underscore emphasis with one shared pure helper used by both `scanLine` and `flattenInline` in `scripts/demo-video/script.mjs`: a run of underscores is an emphasis delimiter when it opens (preceded by start, whitespace or punctuation and followed by a non-space) or closes (preceded by a non-space and followed by end, whitespace or punctuation), and is kept when word characters sit on both sides so intraword underscores survive. Asterisk and strikethrough handling is unchanged.
- Refuse empty, `.` and `..` frame names explicitly in `readTake` in `scripts/demo-video/assemble.mjs` beside the existing plain-basename check, so the refusal names the frame before any resolution or output.
- Pin the ordering case through the runner rather than calling the parser directly, because the ordering is assembled in `loadParsedDemo` and `runCheck` in `scripts/demo-video.mjs`.

## Preserved behavior

1. A passageless script still prints `script.md:1: no spoken passage` before link and executable problems — `reports a passageless script alongside link and executable problems` in `scripts/demo-video.test.mjs` must keep passing, guarding the passageless-before-file-problems order.
2. Parser problems still print before link and executable problems for a script with a passage — `prints parser link and executable problems in pinned order` in `scripts/demo-video.test.mjs` must keep passing.
3. `snake_case_file.md` keeps its underscores and asterisk emphasis still flattens — `flattens emphasis code links and images in passage text` in `scripts/demo-video/script.test.mjs` must keep passing.
4. Escaped parentheses in bare and angle destinations still resolve to literal parentheses — `resolves escaped parentheses in an angle destination` and the single-pass escape case in `scripts/demo-video/script.test.mjs` must keep passing.
5. A frame name that is not a plain basename still fails naming the frame and deletes nothing — `fails on a frame file that is not a basename, keeping frames and the outside file and writing nothing` in `scripts/demo-video/assemble.test.mjs` must keep passing.
6. A fresh clone is still left in place when its dry-run push has no write access — `leaves a fresh clone in place when the dry-run push has no write access` in `scripts/demo-video/repository.test.mjs` must keep passing unchanged, since finding 2 corrects the description only.
7. A missing or outside-directory link and an executable script outside `data/` are still reported by `checkFiles` — the cases in `scripts/demo-video/files.test.mjs` must keep passing unchanged, since finding 1 corrects the description only.

## Assumptions

1. The pull-request body at the starting head misstates or omits the behaviours in `scripts/demo-video.mjs` `runCheck` (which prints `linkProblems` and `executableProblems` after the parser lines), `scripts/demo-video/repository.mjs` `pullDemos` (existing-clone checks before fetch; fresh-clone `assertWriteAccess` after cloning and `persistCredentials`), and `ensureDemosIgnored` (both pull branches, info/exclude write when not ignored and not tracked).
2. The changed paths at the starting head lie under `scripts/`, `ai/tasks/`, `src/` config and sandbox, product specs and plans, and top-level config files, with no path under `web/`; the Screenshots correction names those areas as its anchor.
3. Existing spec text in `product/specs/demo-videos.md` already promises destination escapes resolving in bare and angle destinations, emphasis flattening, a frame that is not a plain file name failing, and the passageless line printing after parser problems and before link and executable problems, so the code fixes bring the code up to the spec and the spec is clarified only where a boundary was implicit.

## Existing functionality

1. `parseLinkAt` in `scripts/demo-video/script.mjs` already skips an escaped `>` while finding the end of an angle-bracketed link, and `resolveDestinationEscapes` already resolves escapes in one left-to-right pass; `parseDestination` reuses both ideas instead of a new destination grammar.
2. `scanLine` and `flattenInline` in `scripts/demo-video/script.mjs` already strip asterisk runs and `~~` and handle escapes and code spans before any underscore branch, so an underscore branch placed with them inherits literal code-span and escaped-underscore behaviour.
3. `readTake` in `scripts/demo-video/assemble.mjs` already refuses a frame whose name is not its own basename before clip resolution, captions, encoding or deletion; the empty/dot refusal joins that same guard and message.
4. `loadParsedDemo` in `scripts/demo-video.mjs` already appends `script.md:1: no spoken passage` to the mapped parser problems, and `runCheck` already appends link then executable problems, so finding 9 needs only the combined case.

## Implementation steps

1. In `scripts/demo-video/script.mjs`, make `parseDestination` find the first unescaped `>` for an angle destination, then run `$janissary/scripts/run.mjs check-diff`.
2. In the same file, add the shared underscore-emphasis helper and use it from `scanLine` and `flattenInline`, then run `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-video/assemble.mjs`, extend the `readTake` frame-name guard to refuse empty, `.` and `..` names, then run `$janissary/scripts/run.mjs check-diff`.
4. Add the parser, assembly and ordering cases named under Tests, then run `$janissary/scripts/run.mjs check-diff`.
5. Clarify `product/specs/demo-videos.md` for the escaped-`>` angle boundary, underscore emphasis keeping intraword underscores, and empty/dot frame names, then run `$janissary/scripts/run.mjs check-diff`.
6. Promote this plan to complete, remove the resolved grouped entry whole from `product/backlog/pull-request.md` restoring the skeleton if drained, commit and push to the same head branch, then correct only the named pull-request description paragraphs through `./temp/pr-body.md` and `gh pr edit`, then run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/script.test.mjs`: an escaped `>` inside an angle destination collects `data/a>b.md` whole and a following link is still collected (requirement 6); underscore emphasis in passage text flattens `_gently_` and `__boldly__` while `snake_case_file.md` keeps its underscores (requirement 7); underscore emphasis inside link text flattens the same way (requirement 7).
- `scripts/demo-video/assemble.test.mjs`: frame files of `''`, `'.'` and `'..'` each fail naming that frame as not a frame file name, with no runner calls, ordinary frames kept, and no captions, concat or MP4 written (requirement 8).
- `scripts/demo-video.test.mjs`: a passageless script whose only line is a malformed hold, also linking a missing file beside an executable script, prints the parser problem, then the passageless line, then the link problem, then the executable problem through the runner (requirement 9).

## Out of scope

- No production change in `scripts/demo-video/repository.mjs`, `scripts/demo-video/files.mjs` or `scripts/demo-video.mjs`: findings 1 to 5 and 9 describe behaviour the code already has, so only the description and the ordering test change there.
- No change to pull ordering, check problem wording, frame deletion, or any behaviour beyond the three code defects.
- No edit to `documentation/user-documentation/` or `documentation/developer-documentation/`, and no help update unless a help page already describes a changed command, flag or binding.
- No merge, close, title change, or unrelated description paragraph edits.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step and at the end. Manual verification: parse `[x](<data/a\>b.md>)` and a passage with `_gently_`, `__boldly__` and `snake_case_file.md` through `./scripts/run.mjs demo-video check` fixtures and confirm the whole destination is checked and the spoken text is flattened as specified; feed take frames named `''`, `'.'` and `'..'` to `assemble` and confirm the named refusal with nothing written; read the corrected pull-request body and confirm only the named paragraphs changed, the fresh-clone dry-run wording matches `pullDemos`, and Edge case 14 cites `applies the shared demo loading refusals to a name starting with a hyphen`.
