# Replace the released video and captions in place with demo-video release

**Complexity: 4/10** — ~190 added production lines in 1 new unit editing 1 existing file, 4 requirements and 9 test scenarios (p=5.01)

Source plan: `./product/plans/complete/demo-videos-from-prose-script.md`. This is subplan 9 of 12; it depends on `demo-videos-from-prose-script-8-assemble-video.md` (the `temp/demos/<name>/<name>.mp4` and `captions.vtt` outputs) and `demo-videos-from-prose-script-3-repository-pull.md` (the resolved demo repository). It adds the `release` subcommand to the entry point.

## Goal

Publish the assembled video and captions onto the one release tagged `<name>` in the demo repository, replacing the previous files in place so the release URL never changes, and leaving a file's previously released asset in place when that file's upload or digest check fails before its swap.

## Requirements

1. One release tagged `<name>` holds the video as `<name>.mp4`, replaced in place so its URL never changes. ("the single file `<name>.mp4` on one release tagged `<name>`, replaced in place … so its URL never changes")
2. The same release holds the captions as `<name>.vtt`. (user answer: "the file is part of the release")
3. A failed upload leaves the previously released files in place. (user answer: "Upload first, then swap names") This guarantee is per file: a file whose upload or digest check fails before its own swap keeps its old asset under its real name, and a failed rename into place rolls that file's old asset back. It does not promise that both files stay the old pair when the first file has already swapped successfully and the second then fails.
4. The release notes name the matching demo repository commit. ("The release notes name the matching commit")

## Design decisions

- A released file is replaced one file at a time by upload, check and rename: the new file is uploaded under the temporary asset name `<real filename>.tmp`, the digest GitHub reports for it is checked against the local file, any existing old asset is renamed aside to `<real filename>.old`, the new asset is renamed from `.tmp` to the real name, and the aside old asset is then deleted. On a first release, when no old asset exists, the aside and delete steps are skipped and the `.tmp` asset simply renames into place. If the rename into place fails after the aside, the old asset is renamed back to its real name before the failure is reported; if the upload, the digest check, or the rename aside fails, no rename into place is attempted and that file's old asset (if any) stays under its real name. GitHub has no single-step replace and refuses to rename an asset onto a taken name, so that file's URL fails for about one call between the aside and the rename into place — accepted in the source plan, which tried the whole order on a temporary release and saw the URL stay the same serving the new bytes.
- Startup order, before the first upload: confirm both local inputs exist and read the demo commit (next bullet); create the `<name>` release if it is missing; clear leftover `.tmp` and `.old` assets for this demo's two real filenames; only then upload. A missing release has no assets to clear, so creating it before clearing changes nothing, and clearing never touches an asset under a real name.
- The demo commit named in the notes is the full `HEAD` SHA of the `demos/` clone, read before any `gh` mutation so an unreadable `HEAD` stops the run before anything is uploaded; in the build order `pull` and subplan 5's captions `push` have left that clone clean and current (assumption 3). The notes are set to that SHA only after both files have swapped, and the release URL is then returned for the entry point to print. A failure after a file's swap has completed — deleting its aside old asset, swapping the next file, or setting the notes — does not roll that file back; a failed delete of the aside old asset leaves it for the next run's startup clearing.
- File order is fixed: `<name>.mp4` first, then `<name>.vtt`. The failure outcome is therefore per file, not pair-atomic: a failure before the mp4's swap leaves both old files serving (nothing has swapped yet and the vtt is not attempted); a failure on the vtt after the mp4 swap completed leaves the mp4 serving the new bytes and the vtt serving the old. Requirement 3 states only the per-file guarantee, and this plan promises no cross-file rollback.
- The script uses only Node built-ins and argument-array `gh` calls against the repository resolved by subplan 3 (`scripts/demo-video/repository.mjs`); tests replace only that `gh` process call. Immutable releases being off on the demo repository remains a human precondition (assumption 1): no code in this subplan sets or checks that repository setting, and subplan 3's `pull` refusal covers the repository existing and the token's read/write access, not the immutable-releases setting.
- `gh release upload` names the asset after the uploaded file's base name (a `#` suffix on the path only sets the display label), so each input is hard-linked — falling back to a copy when linking fails — under its `.tmp` name in the same output directory for the upload, and that staging link is removed after the upload attempt; the local inputs themselves are never renamed or deleted.

## Preserved behavior

None found.

## Assumptions

1. A person created the demo repository with one commit and immutable releases off: `demo-videos-from-prose-script.md:143` "immutable releases off" (source assumption 12). This is a human precondition only — nothing in this subplan sets or checks the immutable-releases setting.
2. The demo repository exists and the project's GitHub token can read and write it, because subplan 3's `pull` already stops the build otherwise (`demo-videos-from-prose-script.md:21` "read and write access to the demo repository"); this subplan reuses subplan 3's resolved `owner/name` rather than resolving or hard-coding a repository of its own.
3. The assembled outputs exist at `temp/demos/<name>/<name>.mp4` and `temp/demos/<name>/captions.vtt` from subplan 8 (`demo-videos-from-prose-script-8-assemble-video.md`, "`temp/demos/<name>/captions.vtt`"), and in the build task's order (subplan 11) subplan 5's captions `push` has landed before `release`, so the `demos/` `HEAD` read at release time is the commit that contains those captions.

## Existing functionality

1. `src/plugins/video/snapshot-ffmpeg.ts:10` `extractFrame` is the repository's pattern for argument-array subprocess calls (`execFile('ffmpeg', [` at line 11, with the error carrying `stderr`); the release module's injectable `gh` runner follows it for `gh` calls instead of building shell strings.
2. `scripts/git-fixture.mjs:39` `createRepo` is available to tests that need a commit SHA to name in the notes, though the release tests themselves fake the `gh` process layer.

## Implementation steps

1. Add `scripts/demo-video/release.mjs`, taking the demo repository resolved by subplan 3's `repository.mjs` and the demo `<name>`: first confirm `temp/demos/<name>/<name>.mp4` and `temp/demos/<name>/captions.vtt` both exist and read the full `HEAD` SHA from the `demos/` clone, failing before any `gh` call if either is unavailable; then create the `<name>` release if missing and clear leftover `.tmp`/`.old` assets for the two real filenames; then replace `<name>.mp4`, and only on its success `<name>.vtt`, each by upload to `<real filename>.tmp`, GitHub-reported digest check against the local file, rename of any old asset aside to `<real filename>.old`, rename of the new asset into the real name, and deletion of the aside old asset — stopping at the first failure, rolling the old asset's name back if the rename into place fails, and never touching the release notes on a failure path; finally, after both swaps, set the notes to the SHA read at the start and return the release URL. All `gh` calls go through one injectable argument-array runner using only Node built-ins. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Wire `release <name>` into `scripts/demo-video.mjs` beside the other subcommands, reusing the entry point's existing demo-name validation and subplan 3's repository resolution: print the returned release URL as one short plain line on success, and exit non-zero with one problem line on failure, with the per-file outcome of Design decisions (a file that failed before its swap keeps its old asset; a file that already swapped stays swapped). Update `product/specs/demo-videos.md` with a Releasing a video section stating this behavior, and pin the `release` dispatch, its usage text and the updated subcommand listing in `scripts/demo-video.test.mjs` against a fake `gh` on `PATH` (no real release calls). Build command: `$janissary/scripts/run.mjs check-diff`.

Step 1 is green alone against a fake `gh` layer (only the `gh` process call replaced; the `HEAD` comes from a real fixture git repository); step 2 only dispatches and prints.

## UI design

1. **The release.** Viewers reach the video at the release tagged `<name>` in the demo repository, the file `<name>.mp4` with `<name>.vtt` beside it; its URL is the stable address documentation and humans link to (showing videos in documentation is out of scope for the whole feature). The notes name the demo commit the video was built from. During a single file's swap the file may be missing for about one `gh` call between renaming the old asset aside and renaming the new one in; the address itself never changes.
2. **Command output.** `release` prints the release URL on success and one problem line non-zero on failure; no output shows a token.

## Tests

- `scripts/demo-video.test.mjs` (release dispatch through the runner, fake `gh` only): the subcommand listing names `release`; a missing name or an extra argument prints `usage: demo-video release <name>` to stderr and exits non-zero; a successful release prints exactly the release URL and sets the notes to the `demos/` `HEAD`; a failed upload prints one problem line, exits non-zero and leaves the notes unchanged.
- `scripts/demo-video/release.test.mjs`, replacing only the `gh` process call (the `HEAD` comes from a `scripts/git-fixture.mjs` `createRepo` fixture and the two local inputs are temporary files): (1) a missing release is created and both files end under their real names via the `.tmp` rename, with no aside or delete, the notes naming the fixture repo's `HEAD` and the release URL returned (requirements 1, 2, 4); (2) a replacement runs in the exact order — for `<name>.mp4` then `<name>.vtt`: upload to `.tmp`, digest check, rename old aside to `.old`, rename new into the real name, delete the aside old — with `.tmp`/`.old` names never colliding with a real name and the notes set only after both files (requirements 1, 2, 4); (3) leftover `.tmp` and `.old` assets for the two filenames are deleted after the release is ensured and before the first upload, real-named assets untouched (requirements 1, 2); (4) an mp4 upload failure before its swap leaves mp4 and vtt serving the old assets, attempts no vtt swap, sets no notes, and exits non-zero (requirement 3); (5) a digest mismatch on the mp4 stops before any rename aside, with the same old-pair outcome and unchanged notes (requirement 3); (6) a vtt upload failure after the mp4 swap completed leaves the mp4 new and the vtt old, with unchanged notes — pinning the per-file, not pair-atomic, guarantee (requirement 3); (7) a failed rename of the old asset aside leaves that old asset under its real name and attempts no rename into place (requirement 3); (8) a failed rename of the new asset into place restores the old asset's real name (requirement 3); (9) a missing local input file, or an unreadable `demos/` `HEAD`, fails before any `gh` call (requirements 1, 2).

## Out of scope

- YouTube delivery, showing videos in documentation pages, review before release, and keeping earlier videos (source plan Out of scope): a poor video can replace a good one before anyone sees it.
- Creating the demo repository or the release-settings precondition (a human, assumption 1).

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Against a scratch release in a throwaway repository the token can write (point subplan 3's resolution at it with `JANISSARY_DEMOS_REPOSITORY=owner/scratch`): place a first `<name>.mp4` and captions in `temp/demos/<name>/`, run `./scripts/run.mjs demo-video release <name>`, and fetch the printed URL — expect both files on the `<name>` release and notes naming `git -C demos rev-parse HEAD`. Replace the mp4 with a visibly different file, run `release <name>` again, and fetch the same URL — expect the same address serving the new bytes. Then break the mp4 upload (a `gh` stub on `PATH` that fails the upload call) and run again — expect a non-zero exit, unchanged notes, and the previous bytes still serving at that URL, because the mp4 is first and failed before its swap.
