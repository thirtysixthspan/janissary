# Add a no-JavaScript fallback to the Janus demo page

**Complexity: 3/10** — ~5 production lines in 1 file, 5 requirements, 4 test scenarios (p=4.12)

## Goal

A visitor who opens `demo/janus/index.html` with JavaScript disabled sees a stuck `Loading 3D viewer…` line over an empty canvas, because neither the inline helper nor the two classic scripts run. Add one `<noscript>` block that replaces that misleading line with a single sentence saying the 3D viewer needs JavaScript, and pin the structure in the existing page-shell test suite. The scripted experience must keep its exact current behavior.

## Requirements

1. With scripting disabled, the page shows one centered sentence stating that the 3D viewer needs JavaScript, over the same studio backdrop.
2. With scripting disabled, the `Loading 3D viewer…` line is not visible.
3. The page carries exactly one `<noscript>` block, and it owns both the fallback sentence and the style rule that hides the status slot.
4. With scripting enabled, nothing changes: the fallback is inert, and the loading line, the two exact failure sentences, the canvas, the vignette, and the status transitions behave exactly as before.
5. `scripts/demo-janus.test.mjs` asserts the single `<noscript>` block, its exact sentence, and its `#status` hiding rule, and every existing page-shell assertion still passes.

## Design decisions

- Put the `<noscript>` in the body directly after the status slot. With scripting disabled the browser parses its content as ordinary markup, so its `<style>` applies; with scripting enabled the content is raw text and inert, which is why the scripted path cannot be affected.
- Hide the loading line from inside the fallback with `#status { display: none; }` instead of changing `soldier.js` or the inline helper. The scripts never run without JavaScript anyway, and the scripted path keeps its single source of truth for status state.
- Style the fallback sentence with the existing `.status` class but no id, so it inherits the centered fixed positioning, width cap, and typography while the `#status` rule does not hide it.
- Use the exact sentence `This demo requires JavaScript, which is disabled in this browser.`, matching the shape of the existing `This demo requires WebGL, which is unavailable in this browser.` failure message.
- Extend the existing `shows no other on-page text` assertion to strip `<noscript>` blocks along with script bodies and the status slot. Its intent — no unplanned visible text in the scripted path — is preserved, while the intentional no-JS fallback no longer trips it.

## Preserved behavior

1. The loading line keeps its exact text and single-character ellipsis. `scripts/demo-janus.test.mjs` `starts the status slot on the loading line with the single-character ellipsis` must keep passing.
2. The two exact failure sentences and the first-message-wins rule keep working. `reports a load failure only from the loading state`, `reports a load failure when the Three.js global is missing`, and `reports WebGL failure from the probe without constructing a renderer` must keep passing.
3. The renderer still sizes to the viewer, caps the pixel ratio, and hides the status slot on success. `constructs the renderer, sizes it to the viewer, and hides the loading line` must keep passing.
4. The page stays passive and offline. `has no controls or focusable elements in the markup`, `links one relative stylesheet`, `loads the vendor global before the app script as classic scripts`, and `resolves every referenced asset to a file under demo/janus` must keep passing.
5. The resize-failure paths keep reporting through the status slot. The `resize handling` group must keep passing.

## Assumptions

1. The status slot is `demo/janus/index.html:12` `<div id="status" class="status" role="status" data-state="loading">Loading 3D viewer…</div>`.
2. The `.status` rule at `demo/janus/styles.css:31` `.status {` provides the centered fixed positioning, width cap, and typography the fallback can reuse.
3. The test helpers `matches(source, pattern)` at `scripts/demo-janus.test.mjs:54` and `readRule(css, selector)` at `scripts/demo-janus.test.mjs:82` are available for the new structural assertions.
4. The existing no-other-text assertion at `scripts/demo-janus.test.mjs:259` strips script bodies and the status element, so it is the only existing assertion the fallback text would trip.

## Existing functionality

1. `scripts/demo-janus.test.mjs:54` `function matches(source, pattern)` already collects every regex match, so the new group can count `<noscript>` blocks in the same regex-based style as the script and stylesheet helpers.
2. `scripts/demo-janus.test.mjs:82` `function readRule(css, selector)` already reads one selector block, so the hiding rule is asserted by parsing the noscript's style rather than by substring matching.

## Implementation steps

1. In `demo/janus/index.html`, insert a `<noscript>` block directly after the status slot. It holds a `<style>` rule that hides `#status` and one `<div>` carrying the `status` class and the exact fallback sentence. Run `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-janus.test.mjs`, add a `noscriptBlocks(html)` helper beside the other HTML helpers and a `no-JavaScript fallback` group asserting exactly one block, the exact sentence, and a `#status` rule with `display: none` read from the block's style. Extend `shows no other on-page text` to strip noscript blocks too. Run `$janissary/scripts/run.mjs check-diff`.
3. Add a `### No JavaScript` subsection to `product/specs/janus-demo.md` describing the fallback sentence, the hidden loading line, and that the fallback never appears when scripting is enabled. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Surface.** The same full-viewport demo page, with no added controls or focusable elements.
2. **No-JavaScript state.** The centered status position shows one sentence in the existing muted status typography; the loading line is hidden and the canvas stays empty over the studio backdrop and vignette.
3. **Accessibility.** The sentence is ordinary visible static text, not a live region; the canvas keeps its accessible name and the vignette stays `aria-hidden`.
4. **Scripted state.** Unchanged: the fallback is never rendered.

## Tests

In `scripts/demo-janus.test.mjs` (Vitest `server` project via `vitest.config.ts:14`):

- No-JavaScript fallback (requirements 1–3, 5): the document contains exactly one `<noscript>` block; its content contains `This demo requires JavaScript, which is disabled in this browser.`; the style inside it has a `#status` rule with `display: none`.
- Updated scripted-path text assertion (requirement 4): after stripping script bodies, the status element, and noscript blocks, the body still has no other text.
- Preserved: every existing group continues to pass, including the loading-line, failure-sentence, renderer-startup, resize, passive, offline-asset, and vignette assertions.

## Out of scope

- Changing `demo/janus/soldier.js`, the inline helper, or the status state machine.
- New CSS in `demo/janus/styles.css`; the fallback reuses the existing status styling.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Any other demo page or any other no-JS surface in the application.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for the test edit and `scripts/demo-janus.test.mjs` passes.
- Serve `demo/janus/` over local HTTP and open it in a browser context with JavaScript disabled (Playwright `javaScriptEnabled: false`): confirm the one centered sentence appears and `Loading 3D viewer…` does not.
- Open the same page with JavaScript enabled: confirm the fallback sentence never appears, the loading line appears, and it hides on the first frame.
- Reload with JavaScript toggled both ways: confirm the status line and the fallback swap cleanly with no double text.
