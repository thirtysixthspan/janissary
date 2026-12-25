# Pin demo-video release assetId fallback to the listed id

**Complexity: 1/10** — 0 added production lines in 0 production files, 2 requirements and 2 scenarios (p=2.76)

## Goal

No release case in `scripts/demo-video/release.test.mjs` discriminates the `assetId` fallback in `scripts/demo-video/release.mjs`: every listing from the fake `gh` carries both a node-style `id: RA_fake<n>` and a numeric-suffixed `apiUrl`, so every rename and rollback case exercises only the extraction of the numeric id from the trailing `/assets/<digits>` of `apiUrl`. Returning the regex match unconditionally, or returning nothing when there is no match, passes every existing case, so a listing without a usable `apiUrl` would send rename requests to `.../assets/undefined` and fail every asset swap instead of using the id the listing did provide. `assetId` already falls back to the listed `id` when `apiUrl` has no numeric suffix; this fix adds the missing cases that pin that fallback, with no production change unless a case exposes a fault.

## Requirements

1. A listing that omits `apiUrl` entirely still renames every asset by its listed id: the old assets are renamed aside and the uploaded `.tmp` assets are renamed into place for both files, using the listed ids in the rename endpoint, and the release completes with the new contents serving and the notes set to the demos `HEAD`. (Recorded entry: "No release case lists an asset without a numeric apiUrl suffix, so the assetId fallback to the listed id is never discriminated", where its evidence names a case that "omits `apiUrl`")
2. A listing whose `apiUrl` ends non-numerically still renames every asset by its listed id, with the same completed release: the old assets are renamed aside and the uploaded `.tmp` assets are renamed into place for both files, using the listed ids in the rename endpoint, and the notes are set to the demos `HEAD`. (Recorded entry as in requirement 1, where its evidence names a case that "gives it a non-numeric ending")

## Design decisions

- Make no production change in advance: `assetId` in `scripts/demo-video/release.mjs` already extracts the numeric id from a trailing `/assets/<digits>` in `apiUrl` and otherwise falls back to the asset's listed `id`, and `renameAsset` already sends that result to the REST asset endpoint, so each promised result already follows from the code; the missing piece is discrimination, and a new case failing against this code would be fixed in place before the plan is completed rather than silently expanding scope.
- Give the fake `gh` in `scripts/demo-video/release.test.mjs` two listing seams, `omitApiUrl` and `nonNumericApiUrl`, that list each asset under its numeric id with no `apiUrl` key or with an `apiUrl` ending `/assets/pending`, while the default listing keeps the node-style id plus numeric `apiUrl`. The fake REST rename endpoint stays keyed by the numeric id it receives, so the default cases still fail if the node-style id were sent instead of the extracted numeric id, and the new cases succeed only when the listed numeric id is the value sent.
- Add two cases to the existing `releaseDemo` describe in `scripts/demo-video/release.test.mjs`, one per seam, each driving the full replacement of both files and asserting the result, the exact call order (upload, aside rename, into-place rename and aside delete per file, notes last), the serving contents and the notes, so a fallback returning `undefined` fails the rename with a not-found error instead of completing either swap.
- State the newly pinned fallback in the Releasing a video section of `product/specs/demo-videos.md`: an asset is renamed by the numeric id parsed from the trailing `/assets/<digits>` of its `apiUrl` when present, and otherwise by the id the listing reports. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A numeric `apiUrl` suffix still wins over the node-style listed id, so the numeric id extracted from `apiUrl` is what the rename endpoint receives; the representative existing test is 'replaces both files in exact upload, digest, aside, into-place and delete order, setting notes only after both' in `scripts/demo-video/release.test.mjs`, and it guards against the new fallback cases widening the fallback to listed ids that carry a numeric `apiUrl`.
2. A failed rename into place still restores the old asset's real name by renaming its aside copy back; the representative existing test is 'restores the old asset real name when renaming the new asset into place fails' in `scripts/demo-video/release.test.mjs`, and it guards against the fallback change touching the rollback rename of the old asset.
3. A first release with no old asset still uploads and renames each `.tmp` asset into place with no aside rename or delete; the representative existing test is 'creates a missing release and puts both files under their real names with the demos HEAD as notes' in `scripts/demo-video/release.test.mjs`, and it guards against the new listings altering the no-old-asset path.

## Assumptions

1. `scripts/demo-video/release.mjs:99` settles that `assetId` owns the rename id choice, in `"function assetId(asset) {"`.
2. `scripts/demo-video/release.mjs:100` settles the numeric extraction from a trailing `/assets/<digits>`, in `"const match = /\\/assets\\/(\\d+)$/.exec(asset?.apiUrl ?? '');"`.
3. `scripts/demo-video/release.mjs:101` settles the fallback to the listed id when the regex does not match, in `"return match ? match[1] : asset?.id;"`.
4. `scripts/demo-video/release.mjs:105` settles that the chosen id is sent to the REST asset endpoint, in ``"`repos/${repository.owner}/${repository.name}/releases/assets/${id}`"``.
5. `scripts/demo-video/release.mjs:140` settles the aside rename by `assetId(oldAsset)`, in `"renameAsset(assetId(oldAsset), oldName, `failed to rename ${file.realName} aside`);"`, and `:143` settles the into-place rename by `assetId(uploaded)`, in `"renameAsset(assetId(uploaded), file.realName, `failed to rename ${tmpName} into place`);"`.
6. `scripts/demo-video/release.test.mjs:60` settles that every current listing carries both the node-style id and a numeric `apiUrl`, in `"id: `RA_fake${asset.id}`, apiUrl: `https://api.github.com/repos/${REPO}/releases/assets/${asset.id}`"`.
7. `product/specs/demo-videos.md:97` settles the existing per-file swap order the new cases drive, in `"any existing asset is renamed aside to `<real filename>.old`, the new asset is renamed into the real name, and the aside old asset is deleted"`.

## Existing functionality

1. `scripts/demo-video/release.mjs:99` `assetId` already extracts the numeric id from `apiUrl` and otherwise falls back to the listed `id`; the new cases pin its fallback where every existing listing exercises only its extraction branch.
2. `scripts/demo-video/release.mjs:104` `renameAsset` already sends the chosen id to `repos/<owner>/<name>/releases/assets/<id>`; the new cases observe that endpoint through the fake `gh`, whose numeric keying makes a missing or node-style id fail as not found.
3. `scripts/demo-video/release.test.mjs:25` `makeFakeGh` already simulates the release view, upload, delete-asset, edit and REST rename calls behind config seams such as `omitFromListing` and `corruptDigestFor`; the new `omitApiUrl` and `nonNumericApiUrl` seams extend its view listing in the same style.
4. `scripts/demo-video/release.test.mjs:185` the existing replacement case already asserts the exact call order, serving contents and notes for a full successful swap; the new cases assert the same outcome under listings without a numeric `apiUrl` suffix.

## Implementation steps

1. In `scripts/demo-video/release.test.mjs`, extend `makeFakeGh` with the `omitApiUrl` and `nonNumericApiUrl` listing seams named in the design decisions, keeping the default node-style id plus numeric `apiUrl` listing unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/release.test.mjs`, add the two fallback cases named in the Tests section, one omitting `apiUrl` and one giving it a non-numeric ending, each completing the full replacement of both files. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, state the pinned fallback in the Releasing a video section: renaming uses the numeric id from the trailing `/assets/<digits>` of `apiUrl` when present, otherwise the listed id. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/release.test.mjs`: 'falls back to the listed id for every rename when listings omit apiUrl' — with `omitApiUrl` set, the release completes with both new files serving, the notes set to the demos `HEAD`, and the exact upload, aside, into-place, delete and edit call order (requirement 1). Returning `undefined` for a missing suffix sends the renames to `.../assets/undefined`, which the fake endpoint rejects as not found.
- `scripts/demo-video/release.test.mjs`: 'falls back to the listed id for every rename when listings give apiUrl a non-numeric ending' — with `nonNumericApiUrl` set so each listing ends `/assets/pending`, the release completes with the same result, call order, contents and notes (requirement 2). Returning `undefined` for a non-matching suffix fails the renames the same way.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Any production change beyond a fault a new case exposes: `assetId` already states the promised fallback.
- Listings missing both a usable `apiUrl` and a listed id, which no existing promise covers.
- Help pages and the user and developer documentation trees: no help page describes `demo-video` release asset ids, and neither tree is edited by this fix.
- The resolved entry's removal from `product/backlog/pull-request.md` is bookkeeping in the publishing task step, not part of this plan's code change.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development).
2. Mutation checks, each restored afterwards with the check green again and `scripts/demo-video/release.mjs` byte-identical to the starting head unless a new case exposed a fault that was fixed in place: returning `undefined` instead of the listed id in the `assetId` fallback fails exactly the two new fallback cases, by sending the renames to `.../assets/undefined` and rejecting with the rename failure for `example.mp4`, while the numeric-`apiUrl` cases keep passing; returning the regex match unconditionally fails exactly the two new cases by throwing on the null match. The change is incomplete if either mutation passes a new case, a rename goes to `.../assets/undefined`, or a listing without a numeric `apiUrl` suffix does not complete the swap under each asset's listed id.
