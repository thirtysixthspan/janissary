<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The shared demo-loading cases repeat the unknown, missing-script, parser-problem and passageless scenarios already pinned for check and narration separately.
Severity: 2/10, Risk: 1/10
This misses *Each case adds something*: the new describe in `scripts/demo-video.test.mjs` runs both handlers on fixtures whose exact status and stdout lines are already pinned case by case - `../secret` unknown demo (check 'treats a path-shaped name as an unknown demo' and narration 'treats a path-shaped name as unknown and lists no clips' in `scripts/demo-video/narration.test.mjs`), a missing script (the check missing-script cases and narration 'names the missing script and lists no clips'), the parser-problem script of `> Spoken words.` plus an unmarked direction line (narration 'prints parser problems in the script.md shape and lists no clips', and the parser line in check 'prints parser link and executable problems in pinned order'), and the direction-only passageless script (check 'rejects a script with only direction' and narration 'rejects a script with no spoken passage and lists no clips'). `loadParsedDemo` in `scripts/demo-video.mjs` is now the single implementation behind both handlers, so a mistake in it fails the new cases and the existing per-handler cases alike, apart from exact status and empty-stderr assertions on lines already pinned; no new input or result is discriminated.
Every wording change to these shared lines must now be made in several places, and future loading cases can be added to a duplicate block while the shared-loading intent is already established by the single loader function.


