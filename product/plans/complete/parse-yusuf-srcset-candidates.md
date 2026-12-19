# Parse Yusuf demo srcset candidates without splitting data-URI commas

**Complexity: 2/10** — test-only validator repair with 0 production files or lines, 7 requirements, and 8 verification scenarios (p=3.85)

## Goal

Close the static-delivery validation gap in `scripts/demo-yusuf.test.mjs` where `validateDelivery` splits every `srcset` attribute on commas before skipping `data:` candidates. A valid inline candidate such as `<img srcset="data:image/png;base64,iVBORw0KGgo= 1x">` is split at the data-URI comma, and its remainder is resolved as a missing local file. Parse image candidate lists with HTML srcset tokenization so embedded URL commas stay part of their URL, candidate separators after descriptors or trailing URLs still divide candidates, and existing local, remote, empty, and data-candidate handling is preserved.

## Requirements

1. `validateDelivery` parses each `srcset` attribute as an HTML image candidate list: ASCII whitespace separates a URL from its descriptors, a comma inside a URL (including a `data:` URL's payload comma) does not end the candidate, a trailing comma or commas after descriptors separate the next candidate, and empty candidates are ignored. (Backlog issue: `srcset.split(',')` splits valid inline candidates; Proposal: "candidate parsing that follows the HTML srcset tokenization (split after descriptors or whitespace rather than inside a URL, and recognize a leading data: candidate before any comma)".)
2. A scratch copy with `<img srcset="data:image/png;base64,iVBORw0KGgo= 1x">` validates without error, because the inline candidate is recognized as `data:` and skipped as a single candidate. (Proposal: "Add a scratch-copy fixture ... that validates without error".)
3. Candidates that follow a `data:` candidate are still parsed and validated; a remote candidate after one throws `external runtime target ... in srcset`, and a local image candidate after one reaches the direct-image rejection. (Backlog issue: a valid inline candidate must not mask other candidates; Proposal tokenization.)
4. Non-data candidates keep the existing resolution and validation path, labels, and messages: a URL containing a comma remains intact and resolves inside `demo/yusuf/`, a missing local target throws `srcset <url> is missing: ...`, a remote target throws `external runtime target <url> in srcset`, and an existing local image target throws `page loads image file directly: ...`. (Backlog Existing Risk; Proposal: "keeping ... the `srcset <url>` error label".)
5. Existing empty-target and `data:` skips stay in place, existing remote srcset, direct image-file, shipped demo, and static-delivery fixtures keep passing, and no shipped demo or vendored file changes. (Proposal: "keep the existing remote srcset and direct image-file rejection fixtures passing"; Task scope.)
6. New scratch-copy fixtures live in the `Yusuf demo static delivery` describe block, reuse existing copy/rewrite/cleanup helpers, and `product/specs/yusuf-demo-static-delivery.md` describes the candidate-list behavior in behavior-only prose. (Proposal: fixture in the Yusuf demo static delivery block; Task Steps 4 and 5.)
7. The repair changes only `scripts/demo-yusuf.test.mjs`, `product/specs/yusuf-demo-static-delivery.md`, the completed fix plan under `product/plans/complete/`, and `product/backlog/pull-request.md` (restored to the exact empty comment-and-heading skeleton); no documentation, help, shipped demo, vendored file, or PR description changes. (Task Steps 3, 5, 7, and 8; Forbidden rules 1, 2, 7, 8, and 9.)

## Design decisions

- Add a pure helper `parseSrcsetUrls(srcset)` next to `htmlAttribute` in `scripts/demo-yusuf.test.mjs`. It walks a `srcset` value using HTML candidate tokenization: skip leading ASCII whitespace and commas, collect the URL through the next ASCII whitespace, strip trailing commas from a URL that ends with one, and otherwise skip descriptor text through the next comma; return the non-empty candidate URLs in order. (Requirements 1 and 4; Assumptions 1 and 2.)
- Replace only the `srcset.split(',')` loop inside `validateDelivery` with iteration over `parseSrcsetUrls(srcset)`, keeping the `url === '' || url.startsWith('data:')` skip, the `srcset ${url}` label, and the `addFile(resolveTarget(...))` calls unchanged. (Requirements 1–5; Assumptions 2 and 3.)
- Add three scratch-copy fixtures in the `Yusuf demo static delivery` describe block: an inline data-URI candidate that validates, a data-URI candidate followed by remote and local image candidates that fail at the later candidates, and a comma-containing local filename that reaches the direct-image error after creating the scratch file. Reuse `copyStaticDemoToScratch`, `rewriteScratchFile`, and the `afterEach` cleanup. (Requirements 2–4 and 6; Assumptions 3 and 4.)
- Update the existing `Same-origin resource graph` section of `product/specs/yusuf-demo-static-delivery.md` to state that srcset candidates are read as HTML image candidate lists, inline `data:` candidates are skipped, and commas inside URLs stay part of their URL. (Requirement 6; Assumption 5.)

## Preserved behavior

1. Existing empty and `data:` candidate handling and the `srcset <url>` label: `srcset` validation continues to skip empty values and URLs starting with `data:`, and missing or remote targets keep the label. Guarded by existing `rejects remote srcset and inline style URL targets in scratch copies` in `scripts/demo-yusuf.test.mjs`.
2. Existing remote srcset rejection: `https://example.com/candidate.png 1x` continues to throw `external runtime target https://example.com/candidate.png in srcset`. Guarded by `rejects remote srcset and inline style URL targets in scratch copies`.
3. Existing direct image-file rejection: a plain `<img src>` and a `<img srcset="./candidate.png 1x">` scratch copy still throw `page loads image file directly: demo/yusuf/referenced.png` and `page loads image file directly: demo/yusuf/candidate.png`. Guarded by `rejects a referenced image file in a scratch copy`.
4. Shipped demo validation: the committed `demo/yusuf/` resource graph still validates with no missing or external target. Guarded by `loads only same-origin resources inside demo/yusuf and follows vendor helpers`.
5. Other static-delivery checks and all vendor, model, page-text, and accessibility tests remain untouched and passing. Guarded by the full `scripts/demo-yusuf.test.mjs` server suite.

## Assumptions

1. `scripts/demo-yusuf.test.mjs:433-437` defines `htmlAttribute(attributes, name)`, which returns quoted or unquoted attribute values with embedded commas intact; `:1255-1265` currently reads `htmlAttribute(attributes, 'srcset')` and loops over `srcset.split(',')`.
2. `scripts/demo-yusuf.test.mjs:1251-1266` scans markup tags after stripping script and style blocks, reads `style` and `srcset`, and calls `addFile(resolveTarget(indexFile, url, label), label)` with label `srcset ${url}`; `:1300-1304` throws `page loads image file directly: ...` for any image extension in `resources`.
3. `scripts/demo-yusuf.test.mjs:414-446` provides `copyStaticDemoToScratch`, `rewriteScratchFile`, and scratch writes under `temp/`; `:81-84` removes the fixture directory after each test. `:2395-2451` holds the existing remote srcset and direct image-file fixtures in the `Yusuf demo static delivery` describe block.
4. `eslint.config.mjs:121-122` exempts `scripts/**/*.mjs` from `max-lines`, `scripts/diff-checks.mjs:52,58` runs the server test check for `scripts/` changes, and `vitest.config.ts:14` includes `scripts/**/*.test.mjs`; the suite currently has 100 passing tests via `npm run test:server -- scripts/demo-yusuf.test.mjs`.
5. `product/specs/yusuf-demo-static-delivery.md:3-5` holds the `Same-origin resource graph` contract; `product/backlog/pull-request.md:1-13` holds the leading comment, heading, and the single selected entry; master's file is only the comment, blank line, and heading.

## Existing functionality

1. `scripts/demo-yusuf.test.mjs:433-437` already extracts HTML attribute values, and `:1251-1266` already visits every markup tag's `srcset` and routes non-data URLs through `resolveTarget` and `addFile`; replace only the splitting loop.
2. `scripts/demo-yusuf.test.mjs:1160-1170` (`connectCssSource`) already uses a direct `specifier.startsWith('data:')` skip and `addFile(resolveTarget(...))` validation pattern for CSS URLs; keep that pattern in `validateDelivery`.
3. `scripts/demo-yusuf.test.mjs:414-446` already provides scratch-copy and rewrite helpers for static-delivery fixtures, and `:2395-2451` shows how srcset and image-file fixtures assert their errors.
4. `product/specs/yusuf-demo-static-delivery.md:3-5` already owns the static-delivery validation contract; extend that section rather than creating a new spec.

## Implementation steps

1. Add `parseSrcsetUrls(srcset)` beside `htmlAttribute` in `scripts/demo-yusuf.test.mjs` implementing the HTML srcset URL tokenization described in Design decisions, then replace the `srcset.split(',')` loop in `validateDelivery` with iteration over its result while preserving the empty and `data:` skips, the `srcset ${url}` label, and the `addFile`/`resolveTarget` calls. Run `$janissary/scripts/run.mjs check-diff` (quiet equivalent `npm --silent run check:diff -- --quiet`) and `npm run test:server -- scripts/demo-yusuf.test.mjs`, confirming the existing 100 tests stay green.
2. Add the three scratch-copy fixtures to the `Yusuf demo static delivery` describe block in `scripts/demo-yusuf.test.mjs`: one inline data-URI candidate validates; one data-URI candidate followed by remote and local image candidates throws at the following candidates; and one comma-containing local image file throws `page loads image file directly: demo/yusuf/candidate,name.png`. First run the new assertions against the previous split behavior to confirm they fail there (the data-URI and comma-local cases report a missing local file, and the mixed case fails before the remote check), then confirm all pass with the new parser. Run check-diff and `npm run test:server -- scripts/demo-yusuf.test.mjs`.
3. Update `product/specs/yusuf-demo-static-delivery.md` in the `Same-origin resource graph` section with behavior-only prose for srcset candidate lists, embedded URL commas, inline data-URI skipping, and continued validation of later candidates. Run check-diff and read the section against requirement 6.
4. Promote the plan from `product/plans/ready/parse-yusuf-srcset-candidates.md` to `product/plans/complete/parse-yusuf-srcset-candidates.md` with plain `mv`; remove the resolved entry from `product/backlog/pull-request.md` (lead `*` bullet through `Proposal` paragraph and separating blank lines), restoring the exact master comment-and-heading skeleton when empty. Run check-diff and the demo test command, inspect `git diff` and `git status`, commit with `$janissary/scripts/run.mjs pr-commit`, and push to the PR branch per Step 8 with the bounded pull-rebase-and-push retry.

## Tests

- `scripts/demo-yusuf.test.mjs`, in `Yusuf demo static delivery`: add an inline data-URI fixture `<img srcset="data:image/png;base64,iVBORw0KGgo= 1x" alt="">` that calls `expect(() => validateDelivery(scratch)).not.toThrow()`. This reproduces the backlog bug: the old `srcset.split(',')` loop treats `iVBORw0KGgo= 1x` as a local URL and throws `srcset iVBORw0KGgo= is missing: demo/yusuf/iVBORw0KGgo=`.
- Add a mixed fixture with `<img srcset="data:image/png;base64,iVBORw0KGgo= 1x, https://example.com/after.png 2x" alt="">` expecting `/external runtime target https:\/\/example\.com\/after\.png in srcset/`, and a second scratch with `<img srcset="data:image/png;base64,iVBORw0KGgo= 1x, ./candidate.png 2x" alt="">` plus a `candidate.png` file expecting `/page loads image file directly: demo\/yusuf\/candidate\.png/`. These ensure a data-URI candidate skips only itself and the comma-separated candidates after it are still validated; both fail with the old split loop on the missing `iVBORw0KGgo=` piece.
- Add a comma-containing local file fixture: write `demo/yusuf/candidate,name.png` in a scratch copy and use `<img srcset="./candidate,name.png 1x" alt="">`, expecting `/page loads image file directly: demo\/yusuf\/candidate,name\.png/`. The old split loop instead reports missing `./candidate` and `name.png`, so this pins comma-preserving URL tokenization.
- Keep all 100 existing tests in `scripts/demo-yusuf.test.mjs` passing unchanged, especially `rejects remote srcset and inline style URL targets in scratch copies`, `rejects a referenced image file in a scratch copy`, `loads only same-origin resources inside demo/yusuf and follows vendor helpers`, and the static-delivery spec checks.
- `product/specs/yusuf-demo-static-delivery.md`: read the updated `Same-origin resource graph` section and confirm it records the candidate-list behavior without code, file paths, or implementation details.

## Out of scope

- Editing `demo/yusuf/` page, styles, model, source, reference, or vendored Three.js files.
- Changing `validateDelivery`'s import-map, script, CSS, vendor, model, budget, page-text, or other static-delivery checks beyond the srcset candidate loop.
- Adding a `srcset` descriptor grammar validator or rejecting malformed srcset descriptors; the validator only extracts candidate URLs to check resource delivery.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, `help/`, `package.json`, `package-lock.json`, `src/`, `web/`, or ESLint and Vitest configs.
- Resolving any other backlog entry, changing the PR description, running `npm run check`, merging or closing the PR, amending published commits, or force-pushing.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and confirm lint and the selected server tests pass for the changed `scripts/demo-yusuf.test.mjs`.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm all 100 existing tests plus the 3 new srcset fixture tests pass.
- Confirm the new data-URI fixture fails under the old `srcset.split(',')` behavior: the remainder `iVBORw0KGgo= 1x` resolves as missing, while the fixed validator skips the whole `data:image/png;base64,iVBORw0KGgo=` URL. Confirm mixed candidates after a data-URI still hit the remote and direct-image errors, and the comma-containing local filename reaches the direct-image error.
- Inspect `git diff` and `git status` to confirm only `scripts/demo-yusuf.test.mjs`, `product/specs/yusuf-demo-static-delivery.md`, the completed plan under `product/plans/complete/`, and the drained `product/backlog/pull-request.md` skeleton changed; confirm no shipped demo or vendored file changed.
