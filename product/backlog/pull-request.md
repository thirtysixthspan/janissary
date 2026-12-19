<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reject malformed accessor byte offsets in the offline GLB deliverable validator.

Existing Issue: The `validateGlb` accessor check in `scripts/demo-yusuf.test.mjs` computes `offsetBytes + last > view.byteLength` without requiring `accessor.byteOffset` to be a non-negative safe integer, so a scratch GLB accessor with a negative, fractional, or string byte offset passes validation even though its byte range starts outside its buffer view, contradicting `product/specs/yusuf-demo-model-validation.md`. Severity: 4/10

Existing Risk: 3/10 - A malformed GLB with an out-of-range or non-integer accessor byte offset passes the deliverable gate and can drive out-of-range or coerced reads in the accessor decoding path instead of being rejected at validation.

Proposal Risk: 1/10 - Adding the offset integer check and focused scratch fixtures rejects malformed metadata while the committed model and all valid accessors keep passing.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "reject malformed accessor byte offsets in the GLB deliverable validator". In `scripts/demo-yusuf.test.mjs` `validateGlb`, resolve `const offsetBytes = accessor.byteOffset ?? 0` and throw an invalid accessor byte-offset error unless `Number.isSafeInteger(offsetBytes) && offsetBytes >= 0` before computing `last`; likewise validate any declared `view.byteStride` as a positive safe integer before using it in the accessor range calculation. Add minimal scratch GLB fixtures in the `Yusuf demo GLB validator` block for negative, fractional, and string `byteOffset` values plus a fractional `byteStride`, asserting they throw the new validation error, and keep the existing valid committed-model and fixture assertions unchanged. Verify by running `npm run test:server -- scripts/demo-yusuf.test.mjs` after the edit and confirming the new fixtures fail on the current validator and pass with the check while the committed model still validates.


* Add the plan-promised minimal GLB fixtures for all six accessor component sizes and binary-payload bounds.

Existing Issue: The plan's Tests section promises minimal scratch GLBs covering all six glTF component byte sizes and buffer-view bounds against both the declared buffer length and BIN payload, but `scripts/demo-yusuf.test.mjs` only builds scratch accessors with component types 5122, 5125, and 5126, leaving signed BYTE 5120 completely unexercised and 5121 and 5123 covered only incidentally by the committed model, while its embedded-image payload-overrun fixture is rejected earlier by the buffer-length check so the view and image BIN-payload branches are never reached. Severity: 4/10

Existing Risk: 3/10 - A regression in BYTE or UNSIGNED_BYTE/UNSIGNED_SHORT accessor sizing, or in the view and image bounds checks against the BIN payload, still passes the offline suite and weakens the model-delivery gate.

Proposal Risk: 1/10 - Adding the named fixtures closes the coverage gap without changing the committed model, budgets, or validator behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "cover all accessor component sizes and BIN payload bounds in the GLB validator tests". In the `Yusuf demo GLB validator` block of `scripts/demo-yusuf.test.mjs`, add minimal scratch GLB fixtures exercising component types 5120, 5121, 5122, 5123, 5125, and 5126 for valid in-bounds accessors and for out-of-bounds signed/unsigned byte, short, and int widths, including bufferless accessors. Add buffer-view fixtures that exercise the bounds against the declared buffer length and against the BIN payload, adjusting the fixture or validation order where the earlier buffer-length check currently intercepts the payload-overrun case, and make the embedded-image payload-overrun fixture fail on the intended image/view bound rather than the earlier buffer check. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs` that all new and existing fixtures pass and that each new fixture targets its intended error message, and keep `product/specs/yusuf-demo-model-validation.md` aligned with the tested behavior.


* Add the plan-promised static-delivery scratch fixtures for module re-export validation.

Existing Issue: The plan's Tests section promises the static-delivery tests cover static imports and re-exports anywhere, but `scripts/demo-yusuf.test.mjs` has no scratch fixture that adds `export * from` or `export { ... } from` to a remote or missing target or rejects an export declaration in a classic script, so the re-export and classic-export branches in `validateDelivery` and `connectScriptSource` are never proven to reject bad module syntax. Severity: 3/10

Existing Risk: 3/10 - A regression that stops validating re-exports or classic export declarations still passes the offline suite, allowing a future page module to pull a remote or missing re-export target past the delivery check.

Proposal Risk: 1/10 - Adding the focused scratch fixtures proves the existing validator branches without changing page or validator behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add static-delivery test fixtures for module re-exports and classic exports". In the `Yusuf demo static delivery` block of `scripts/demo-yusuf.test.mjs`, add scratch-copy tests that write `export * from 'https://example.com/x.js';`, `export { x } from './missing.js';`, and a re-export placed after another statement on the same line into `main.js` and assert the existing external-target and missing-target delivery errors, plus a classic script resource containing an `export` declaration that asserts the classic-export rejection; keep the shipped static-delivery and extension tests untouched. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs` that the new fixtures fail if the re-export or classic-export checks are removed and pass with the current implementation.
