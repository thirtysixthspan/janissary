# Enforce the width limit on generated views in the reference-set size test

**Complexity: 1/10** — one added assertion in an existing test, with 1 requirement and 1 scenario (p=2.32)

## Goal

The `keeps every committed image within the size limits` test promises that every committed reference image stays within the size limits, but its generated-view loop checks only height and byte size while the close-up loop checks width, height, and byte size. A generated view wider than 1024 pixels therefore passes the check the test's own name promises to make. This change makes the generated-view loop enforce the same 1024-pixel width cap so both classes of committed image are bounded in each dimension.

## Requirements

1. In the generated-view loop of `keeps every committed image within the size limits`, a view whose PNG width exceeds 1024 pixels fails the test, matching the existing close-up width assertion. (Work item: "enforce the width limit on generated views in the reference-set size test"; "an image wider than 1024 pixels passes the check its own name promises to make".)

## Design decisions

- Add `expect(header.width).toBeLessThanOrEqual(1024);` beside the height assertion in the generated-view loop, reusing the `header` already read by `pngHeader`. The work item's alternative — a comment documenting a deliberate height-only limit — does not apply: no spec, plan, or code states that views are exempt from the width cap, and the image limits exist to keep reference images small.
- Leave the close-up loop and both 1 MB byte limits unchanged.

## Preserved behavior

1. The test stays green in `yusuf-fallback` mode, where `GENERATED_VIEWS` is skipped and both image loops are empty. Representative existing test: `keeps every committed image within the size limits` in `scripts/demo-janus.test.mjs`.
2. The close-up width, height, and byte assertions keep their current checks and order. Representative existing test: the close-up loop of the same test.

## Assumptions

1. `demo/janus/reference/manifest.json:2` is `"mode": "yusuf-fallback"`, so no generated view is committed today and the new assertion only gains teeth once a generated-mode manifest exists.
2. `scripts/demo-janus.test.mjs:503` `pngHeader(file)` already returns `width` from the IHDR (`bytes.readUInt32BE(16)`), so the assertion needs no extra file read.
3. `scripts/demo-janus.test.mjs:616` the close-up loop already asserts `expect(header.width).toBeLessThanOrEqual(1024);`, the cap being mirrored.

## Existing functionality

1. `scripts/demo-janus.test.mjs:606` `keeps every committed image within the size limits` already loops over generated views and reads each header; the new assertion extends that loop instead of adding a new test.
2. `scripts/demo-janus.test.mjs:500` `pngHeader` centralizes PNG dimension and byte reads for both loops.

## Implementation steps

1. Add `expect(header.width).toBeLessThanOrEqual(1024);` immediately before the existing height assertion in the generated-view loop of the reference-set size test. Run `$janissary/scripts/run.mjs check-diff`; the changed `scripts/` file selects the server test project, which runs `scripts/demo-janus.test.mjs` and passes in fallback mode.
2. Add one sentence to the Reference set section of `product/specs/janus-demo.md` stating that every committed reference image stays within 1024 pixels in each dimension and 1 MB. Run `$janissary/scripts/run.mjs check-diff` again.

## Tests

This is a test-only change: `scripts/demo-janus.test.mjs` is itself the test, so there is no separate test to write. The new assertion is verified by running the file under the server Vitest project, which stays green in `yusuf-fallback` mode. The width branch cannot be exercised from committed data because no generated view exists; it mirrors the already-covered close-up width check.

## Out of scope

- Generating or committing a generated-mode manifest and views, which needs an image-generation tool that is unavailable here.
- Changing the documented 1 MB byte cap or the close-up limits.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm the server test project runs `scripts/demo-janus.test.mjs` green.
- Read the generated-view loop in `scripts/demo-janus.test.mjs` and confirm it now asserts width, height, and byte size, while the close-up loop is unchanged.
