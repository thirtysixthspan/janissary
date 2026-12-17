# Name the image when the browser cannot decode it

**Complexity: 3/10** — ~15 added lines in one script, 5 requirements, 4 test scenarios, 2 new helper functions (p=4.36).

## Goal

`scripts/demo-janus-reference.mjs` stops with one error line when a listed reference image cannot be decoded, but that line is only `the browser could not decode it`: the image's identity is lost even though every neighboring extraction error prefixes the manifest path and the view or close-up entry. A reader with one corrupt image among a dozen has to bisect the manifest by hand. Name the failing entry and its listed image in the decode error, without changing a successful run.

## Requirements

1. When a listed view image cannot be decoded, the run stops with one error line that begins with `demo/janus/reference/manifest.json`, names the view entry as `views.<name>.path` with its listed image path in quotes, and ends with the browser's decode sentence, with no Playwright wrapper or stack. Quoted from the backlog entry: "an undecodable listed image fails with an error line that names no file, unlike the other extraction errors, which prefix the manifest path and the view or close-up path."
2. When a listed close-up image cannot be decoded, the same line names `closeups` with its listed image path in quotes.
3. The error from `decodeImages` keeps the failure it wrapped as its `cause`.
4. A decode failure still produces no `demo/janus/reference/profiles.json`: the write stays after every image decodes and every record is computed.
5. A successful run keeps producing the same profiles content and the same fallback skip line as before.

## Design decisions

1. **Wrap the decode call in `extractProfiles`, not inside `decodeImage`.** `decodeImage` only knows the resolved file path, while the job knows whether the image is a view or a close-up and which manifest key listed it. The wrap therefore sits where the entry label is available, and `decodeImage` stays a plain browser decode.
2. **Match the neighbors' shape exactly.** `viewRecord` throws `${MANIFEST_PATH}: views.${name}.path ${JSON.stringify(...)}: ${mask.error}` and `materialRecord` throws `${MANIFEST_PATH}: closeups ${JSON.stringify(closeup.path)}: ${stats.error}`; the decode error uses the same prefix and separator so the generated line reads as one family with them.
3. **Extract the loop as a small exported helper instead of testing through the browser.** `extractProfiles` opens a real browser, so the narrowest layer that can demonstrate the behavior is the loop over jobs with its decode function injected. `decodeImages(manifest, jobs, decode)` keeps the existing per-file cache and error wrap, and a test can drive it with a rejecting fake decode.
4. **Keep the detail as the browser's own sentence, but report it as a value.** The prefix names the image; the detail stays `the browser could not decode it`. The page returns that sentence instead of throwing it, because a throw from `page.evaluate` reaches `main` wrapped as `page.evaluate: Error: ... at image.addEventListener.once (...)`, which would bury the named entry in a stack fragment. `decodeImage` throws the clean sentence on the Node side, and the original Playwright error is no longer the cause because there is none to keep; the failure is fully described by the sentence.

## Preserved behavior

1. The committed `demo/janus/reference/profiles.json` content stays valid and unchanged: `scripts/demo-janus.test.mjs`'s profiles.json tests, such as 'matches the manifest mode and the sorted schema' and 'writes every number with at most four decimal places', must keep passing. Regression to guard against: reordering jobs or dropping the per-file cache would change which image is decoded and could change the records.

## Assumptions

1. `decodeImage(page, file)` currently rejects from the image error listener with `the browser could not decode it`, which `page.evaluate` wraps before it reaches `main` (`scripts/demo-janus-reference.mjs:103-126`).
2. `extractProfiles` builds one job per manifest view and per listed close-up, in manifest order, and decodes each distinct file once (`scripts/demo-janus-reference.mjs:150-172`).
3. `main` prints `error.message` with newlines flattened and only writes `PROFILES_PATH` after `extractProfiles` resolves (`scripts/demo-janus-reference.mjs:196-209`).

## Existing functionality

1. `viewRecord` and `materialRecord` already prefix the manifest path and the view or close-up path on their errors (`scripts/demo-janus-reference.mjs:128-148`); the decode error reuses that convention.
2. `validateManifest` already rejects a listed image that does not exist (`scripts/demo-janus-reference.mjs:38`), so the decode error is the browser-level remainder of "listed but unusable".

## Implementation steps

1. In `scripts/demo-janus-reference.mjs`, make the image error listener settle a promise with `false` instead of rejecting, have the page return `{ error: 'the browser could not decode it' }` when the load failed, and have `decodeImage` throw that sentence on the Node side. Add `imageLabel(manifest, job)` returning `views.<name>.path "<path>"` for a view job and `closeups "<path>"` for a close-up job, and `decodeImages(manifest, jobs, decode)` that iterates jobs in order, skips a file already in its map, and on a decode rejection throws `new Error(\`${MANIFEST_PATH}: ${imageLabel(manifest, job)}: ${error.message}\`, { cause: error })`.
2. Replace the inline loop in `extractProfiles` with `const images = await decodeImages(manifest, jobs, (file) => decodeImage(page, file));`, leaving job construction, session release, and `main`'s write-after-success ordering untouched.
3. In `scripts/demo-janus.test.mjs`, import `decodeImages` and add tests: a view decode failure names the view and its listed path, a close-up decode failure names `closeups` and its listed path, the original error is kept as `cause`, and each distinct file is decoded once.
4. Run `$janissary/scripts/run.mjs check-diff` after each step.

## Tests

- `scripts/demo-janus.test.mjs`: 'names the view and its listed image when a view cannot be decoded' and 'names the close-up and its listed image when a close-up cannot be decoded' cover requirements 1 and 2; 'keeps the decode error as the cause' covers requirement 3; 'decodes each distinct file once' guards the caching preserved behavior.

## Out of scope

- Changing `decodeImage`'s data-URL construction.
- Manifest validation errors for missing or malformed entries.
- Browser session handling in `openBrowser`.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- Manual check with the attached browser: temporarily point one `views` entry in `demo/janus/reference/manifest.json` at `manifest.json` (a text file, not a PNG), run `./scripts/run.mjs demo-janus-reference`, and confirm the single stderr line reads `demo/janus/reference/manifest.json: views.<name>.path "manifest.json": the browser could not decode it` while `demo/janus/reference/profiles.json` is unchanged; then restore the manifest. A failure shows either the bare old message or a rewritten profiles file.
