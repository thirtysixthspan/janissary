# Pin the attached Playwright version walk-up and unreadable-version refusal

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements and 3 scenarios (p=2.86)

## Goal

An attached browser whose Playwright client entry sits below its `package.json` must be accepted at that manifest's version, and an attached version that cannot be read must stop with the cannot-read remedy. `readPlaywrightVersion` already walks up from the client entry to the nearest `package.json` and `checkPrerequisites` already maps an unreadable version to that message, but no prerequisite case discriminates either behavior: a read of only the entry directory, or a walk that kept climbing past an unreadable nearest manifest, passes every case today. Adding the missing cases beside the existing below-boundary and at-boundary cases pins both behaviors so a valid attached browser below its manifest is not rejected and a broken version read keeps its pinned remedy.

## Requirements

1. A client entry below its `package.json` is read through the nearest manifest found by walking up from the entry, so an entry in a subdirectory of the package directory is accepted with the parent manifest's version when that version is at least 1.64. (Backlog entry: "No prerequisite case puts the Playwright client entry below its package.json or makes the attached version unreadable, so the walk-up search and the cannot-read-version error are never discriminated.")
2. When the nearest manifest cannot be parsed, or its `version` is missing, empty, not a string, or does not match a version, the prerequisites stop with exactly `Can't read the attached Playwright version. Update Janissary, install the matching Chromium and restart.`, even when a manifest further up holds a valid version, because the nearest manifest is the one read.

## Design decisions

- Make no production change unless a new case fails against the current code: `readPlaywrightVersion` in `scripts/demo-video/repository.mjs` already climbs from the entry directory, returns the nearest manifest's version only when it is a non-empty string, returns null when that manifest does not parse or its version is not a non-empty string, and returns null when no manifest is found, and `checkPrerequisites` already maps a null or unmatching version to the cannot-read message, so the gap named by the entry is missing coverage, not missing behavior.
- Put the nested-entry case in the `pull prerequisites` describe in `scripts/demo-video/repository.test.mjs` beside 'accepts an attached Playwright at the 1.64 boundary', building a client whose entry sits in a subdirectory below a `package.json` holding version `1.66.1` and asserting `checkPrerequisites` returns that version, so reading only the entry directory throws the cannot-read message instead and fails.
- For the unreadable cases, build a nearest manifest that does not parse, and nearest manifests whose version is missing, empty, numeric, or a non-matching string, each with a valid `1.66.1` manifest further up the same walk, and assert the exact cannot-read message for each, so climbing past an unreadable nearest manifest to the valid parent instead of stopping at the nearest one fails, and returning an unchecked version fails with a different error or message.
- Do not pin the no-manifest-to-the-filesystem-root outcome with a fixture case: the walk necessarily leaves the fixture for host ancestors, and a temporary directory under this workspace reaches the installation's own `package.json` above it, so such a case would assert host layout rather than behavior and fail on a valid walk-up; the unreadable-nearest cases pin the same cannot-read mapping deterministically inside the fixture.
- Reuse the existing temporary-directory cleanup tracking and extend the `makePlaywrightClient` fixture area with helpers that write a raw manifest beside or above a nested entry, rather than adding a new harness, so the new cases match the neighboring below-boundary and boundary cases in setup and assertion style.
- State the rule in `product/specs/demo-videos.md` under its pulling heading: the attached version comes from the nearest `package.json` walking up from the client entry, an entry below its manifest uses that manifest's version, and a missing, unparsable or version-less nearest manifest, or no manifest at all, stops with the cannot-read remedy. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A client entry beside its `package.json` below 1.64 still stops naming the found version with the update remedy; the representative existing test is 'stops naming an attached Playwright below 1.64 with the update remedy' in `scripts/demo-video/repository.test.mjs`, and it guards against the walk-up and unreadable cases remaking beside-entry versions acceptable or changing that message.
2. A client entry beside its `package.json` at exactly 1.64 is still accepted; the representative existing test is 'accepts an attached Playwright at the 1.64 boundary' in `scripts/demo-video/repository.test.mjs`, and it guards against the nested-entry case pinning a version the boundary beside it would reject.
3. Missing tools and missing attached-browser variables still stop before, or independently of, the version read with their own remedies; the representative existing tests are 'stops naming a missing ffmpeg and clones nothing' and 'stops with the relaunch remedy when JANISSARY_PLAYWRIGHT is missing and never prints the endpoint' in `scripts/demo-video/repository.test.mjs`, and they guard against the cannot-read message replacing those earlier refusals.

## Assumptions

1. `scripts/demo-video/repository.mjs:67` settles that the walk starts at the client entry's directory, in `"let directory = path.dirname(path.resolve(clientPath));"`.
2. `scripts/demo-video/repository.mjs:71` settles that each step reads that directory's manifest, in `"text = readFileSync(path.join(directory, 'package.json'), 'utf8');"`, and `scripts/demo-video/repository.mjs:73` climbs to the parent on a read failure until the filesystem root returns null at `:74`.
3. `scripts/demo-video/repository.mjs:80` settles that only a non-empty string version is returned from a parsed manifest, in `"return typeof parsed?.version === 'string' && parsed.version !== '' ? parsed.version : null;"`, and `scripts/demo-video/repository.mjs:82` returns null when the nearest manifest does not parse instead of climbing further.
4. `scripts/demo-video/repository.mjs:99` settles that `checkPrerequisites` reads the version through the walk from `browser.clientPath`, in `"const version = readPlaywrightVersion(browser.clientPath);"`, and `scripts/demo-video/repository.mjs:102` settles the cannot-read message for a null or unmatching version, in `"throw new Error('Can\\'t read the attached Playwright version. Update Janissary, install the matching Chromium and restart.');"`.

## Existing functionality

1. `scripts/demo-video/repository.mjs:66` `readPlaywrightVersion` is the nearest-manifest walk: read failure climbs, parse failure or a missing, empty or non-string version returns null at the nearest manifest, and reaching the filesystem root returns null; pin that behavior in place through its caller.
2. `scripts/demo-video/repository.mjs:87` `checkPrerequisites` is the observable prerequisite seam the neighboring boundary cases already assert on directly, returning the found version on acceptance at `:109` and throwing the cannot-read message at `:102` or the below-boundary message at `:107`.
3. `scripts/demo-video/repository.mjs:253` `pullDemos` calls `checkPrerequisites` before any clone or update, so a cannot-read refusal from the new cases is the refusal a real pull prints, and the existing below-boundary pull case pins that pull path.
4. `scripts/demo-video/repository.test.mjs:22` `makePlaywrightClient` writes a valid `package.json` beside the entry and tracks its temporary root for cleanup, and `:37` `baseEnv` supplies that client as `JANISSARY_PLAYWRIGHT` by default with a dummy endpoint secret; the new helpers extend this fixture area and override `JANISSARY_PLAYWRIGHT` as the below-boundary case at `:304` does.
5. `product/specs/demo-videos.md:29` 'Pulling the demo repository' already states resolution and the successful-pull lines; add the attached-version walk-up and cannot-read rule there.

## Implementation steps

1. In `scripts/demo-video/repository.test.mjs`, add a fixture helper beside `makePlaywrightClient` for a client entry nested below a raw nearest manifest with a valid parent manifest above it, then add the cases named in the Tests section in the `pull prerequisites` describe. If any new case fails against the current walk, fix `readPlaywrightVersion` or `checkPrerequisites` in `scripts/demo-video/repository.mjs` minimally so the nearest-manifest walk and the cannot-read mapping hold, and nothing else. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add to the pulling passage that the attached Playwright version is read from the nearest `package.json` walking up from the client entry, that an entry below its manifest uses that manifest's version, and that no manifest, an unparsable nearest manifest, or a missing, empty, non-string or non-matching version stops with the cannot-read remedy. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'accepts an attached Playwright whose entry sits below its package.json' — the entry sits in a subdirectory of a package directory whose `package.json` holds `1.66.1`, and `checkPrerequisites` returns version `1.66.1` (requirement 1); reading only the entry directory finds no manifest there and throws the cannot-read message instead.
- `scripts/demo-video/repository.test.mjs`: 'stops with the cannot-read remedy when the nearest package.json does not parse' — the nearest manifest above the nested entry is not JSON and a valid `1.66.1` manifest sits further up, and the exact cannot-read message is thrown (requirement 2); climbing past the unparsable nearest manifest accepts the parent version instead.
- `scripts/demo-video/repository.test.mjs`: 'stops with the cannot-read remedy when the nearest version is missing, empty, not a string or not a version' — each nearest manifest above the nested entry holds respectively no version, an empty version, a numeric version, or the string `unknown`, with a valid `1.66.1` manifest further up, and each throws the exact cannot-read message (requirement 2); accepting the nearest version field, or climbing to the valid parent, accepts instead of stopping.
- The preserved-behavior tests named above must keep passing unchanged, in particular the below-1.64 naming case, the 1.64 boundary acceptance, and the missing-tool and missing-variable refusals.

## Out of scope

- Changing the walk-up search, the nearest-manifest rule, the 1.64 boundary, the version-matching shape, or either Playwright message: the current code already states the promised behavior, and the entry names only the missing cases.
- Version strings that match the leading version shape, such as a prerelease suffix after `1.66.1`: those are read as their leading version today, and neither this entry nor this fix changes that.
- A fixture case for walking to the filesystem root with no manifest at all: the walk leaves the fixture for host ancestors beyond any temporary directory's control, so the unreadable-nearest cases carry the cannot-read mapping instead, while the spec still states the no-manifest outcome the code returns for.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check for the walk-up: temporarily make `readPlaywrightVersion` stop after the entry directory instead of climbing to the parent, run `npm --silent run check:diff -- --quiet`, and confirm exactly the new nested-entry case fails with the cannot-read message while the beside-entry boundary cases still pass; restore the climb and confirm the check is green again.
3. Mutation check for the nearest unreadable manifest: temporarily make a parse failure or an invalid version at the nearest manifest climb to the parent instead of returning null, run `npm --silent run check:diff -- --quiet`, and confirm exactly the new unparsable-manifest and invalid-version cases fail by accepting the valid parent version; restore the return and confirm the check is green again. The change is incomplete if a nested entry is rejected with the cannot-read remedy, or if an unreadable nearest version is accepted from a manifest further up.
