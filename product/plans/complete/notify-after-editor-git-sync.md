# Notify after an editor save commits to origin
**Complexity: 3/10** — 3 production files, 4 requirements, and 8 verification scenarios (p=4.76)

## Goal

Confirm when saving a git-synced file creates a commit and pushes it, using the same notification as an explicit editor commit.

## Requirements

1. Show `Committed to origin: <git summary>` for a save that creates and successfully pushes a commit, with the bare `Committed to origin` message when Git provides no summary. This follows “issue a notification similar to other commit notifications.”
2. A successful cycle without a commit stays quiet, since the issue calls for a notification “when a gitsync of a file occurs after a save” and ties it to commit notifications.
3. When saves overlap, report each successful commit for the originating editor while it remains open. The issue asks for a notification when the save triggers a git sync.
4. Attribute the notification to the editor that started the save. A replacement editor with the same label receives no notification for that save. This follows the existing ownership rule for save-triggered sync reports.

## Design decisions

- Carry the commit summary through the save result after the pull and push succeed. The existing stage check distinguishes the absence of a commit from a commit with empty output.
- Use `commitSuccessText` and the existing `file-operation` event so manual and automatic commits share their wording and delivery behavior.
- Check editor instance ownership before reporting success, and check the sync generation before updating the icon or reporting failure. A later save can take over the icon while an earlier commit finishes.

## Preserved behavior

1. Saving writes to disk and confirms the local write before the network cycle settles. `writes and updates size synchronously even while the sync cycle is still pending` guards against delaying the local save.
2. A failed sync still reports the first line and links the full output when available. `reports only the first line of a multi-line failure, linking its full output` guards against losing error detail.
3. A superseded cycle cannot report its failure or change the sync icon. `lets only the latest delayed save update sync status or report its failure` guards against stale results.

## Assumptions

1. `src/git/sync.ts:110` calls `commitIfChanged` before pull and push, so the save result can report the summary only after those steps finish.
2. `src/editor/sync-status.ts:17` uses `currentEditorForSync` to check both ownership and generation. These checks can be separated for successful commit reports.

## Existing functionality

1. `src/git/pull.ts:8` defines `pullSummary`, which extracts the last nonempty line of Git output for existing commit reports.
2. `src/editor/commit.ts:49` calls `commitSuccessText` through the `file-operation` notification path.

## Implementation steps

1. In `src/git/sync.ts`, return the optional commit summary from successful save cycles and keep the existing result for cycles without a commit. Extend the existing `GitSync` assertions for changed and unchanged files. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/editor/sync-status.ts`, expose the existing editor ownership lookup for use independently of the sync generation. In `src/editor/save.ts`, send the successful commit notification after checking ownership and keep the generation check for icon updates and failures. Add the editor save regression cases and wire the notification queue into the existing Git-backed save test fixture. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Use the existing file-operation notification surface and the editor's attribution. A successful save commit gets the same line and delivery behavior as a manual commit. The editor still confirms the local save immediately and shows its separate sync status while Git runs.

## Tests

- `src/git/sync.test.ts` checks that a successful save returns Git's summary, a save with no staged change omits it, and a rejected pull or push still returns an error.
- `src/editor/save.test.ts` checks that a pending save emits its success line only when the push finishes, an unchanged cycle has no success line, a superseded save can report its successful commit while the newer save owns the icon, and a closed editor's successful commit does not appear under a replacement. The superseded-save test also covers the bare message for empty Git output.
- `src/editor/save-synced-stale.test.ts` checks that the real push adds the successful commit notification under the saved editor's label.

## Out of scope

Manual commit and pull behavior, git-sync configuration, and notification delivery settings.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary instance with a local Git remote, open `product/backlog/notes.txt`, edit and save it, and wait for the editor's sync status to settle. Verify that the remote has the `sync: notes.txt` commit and the editor is credited for `Committed to origin: <git summary>`. A pushed commit without a matching notification reproduces the original issue.

The scratch browser run showed `Committed to origin: 1 file changed, 1 insertion(+), 1 deletion(-)` and a synced status. The local remote contained `sync: notes.txt`, and the notification record attributed the message to the editor. Before the fix, the regression test's success notification assertion would fail because the save handler only notified on errors.
