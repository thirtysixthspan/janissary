# Clear nested-strip drag click suppression leaking into the next keyboard activation

**Complexity: 2/10** — 4 production lines added across 2 files, 4 requirements and 5 scenarios (p=4.20)

## Goal

After a nested harness strip drag, activating a child open button with the keyboard (or assistive technology) must open that child rather than being swallowed as the drag's trailing click. The drag's own mouse click must still be suppressed so a completed or Escape-cancelled drag does not also open the source child.

## Requirements

1. A detail-0 click on a child open button — the shape produced by keyboard Enter/Space and assistive-technology activation, with no preceding mouse press — is never consumed as drag suppression, even when suppression was armed by a drag that ended or was Escape-cancelled and released outside the source button; it opens the child exactly once.
2. A detail-non-zero (real mouse) click that follows a started drag is still suppressed: after a committed drag released over the source open button, and after an Escape-cancelled drag, the following mouse click does not open the child.
3. Checking suppression always clears the armed flag, so a drag's suppression cannot survive past the next click attempt on a child open button and leak into a later activation.
4. A committed drag released outside the source button still sends exactly one sibling reorder intent naming parent, source, and destination.

## Design decisions

- Make click consumption detail-aware in the reorder hook: `consumeSuppressedClick` takes the click event's `detail`, always clears the flag, and returns `true` only when suppression is armed and `detail` is non-zero.
- Pass the open button's click event detail from `NestedHarnessStrip` into `consumeSuppressedClick`, rather than discarding the event.
- Rely on the existing mouse-down reset: any real mouse activation is preceded by the `mousedown` that `begin()` already uses to clear the flag, so a detail-non-zero click arriving with the flag armed is the drag's own trailing click, while detail-0 activations have no such preceding mouse-down to clear a stale flag.

## Preserved behavior

1. A committed drag released over its own open button sends one reorder and its following mouse click does not open the child — pinned by `suppresses the click-open after a committed drag released over its own open button` in `web/src/harness/NestedHarnessStrip.test.tsx`; the regression to avoid is re-admitting the post-drag click-open the suppression exists to prevent.
2. An Escape-cancelled drag sends no reorder and its following mouse click does not open the child — pinned by `sends nothing on Escape mid-drag, clears the preview, and suppresses the following click` in `web/src/harness/NestedHarnessStrip.test.tsx`.
3. A sub-threshold press remains an ordinary click that opens once and sends no reorder — pinned by `opens once on a sub-threshold click and sends no reorder` in `web/src/harness/NestedHarnessStrip.test.tsx`.
4. A drag against a stale sibling list sends nothing — pinned by `sends nothing when a same-length sibling list changes a non-source identity mid-drag` and `sends nothing when the sibling list loses the source mid-drag` in `web/src/harness/NestedHarnessStrip.test.tsx`.

## Assumptions

1. `web/src/harness/useNestedStripReorder.ts:175` — `consumeSuppressedClick` currently takes no arguments, clears `suppressClickRef`, and returns whether it was armed, regardless of how the click was produced.
2. `web/src/harness/useNestedStripReorder.ts:98` — `begin()` resets `suppressClickRef.current = false` on every mouse-down that starts a potential drag, so a genuine later mouse click (preceded by its own mouse-down) is never wrongly suppressed.
3. `web/src/harness/useNestedStripReorder.ts:82` and `web/src/harness/useNestedStripReorder.ts:130` — suppression is armed both when a started drag is Escape-cancelled and when a started drag ends, regardless of where the pointer is released, which is how it can outlive a drag released outside the source button (where no click lands on the button to consume it).
4. `web/src/harness/NestedHarnessStrip.tsx:80` — the child open button's `onClick` discards the click event and calls `reorder.consumeSuppressedClick()` with no detail.

## Existing functionality

1. `web/src/harness/useNestedStripReorder.ts:94` — `begin()` already owns the mouse-down path and the suppression-flag reset; reuse it unchanged.
2. `web/src/harness/useNestedStripReorder.ts:175` — `consumeSuppressedClick` is the single consumption point shared by every child open button; change its contract there rather than adding per-button logic.
3. `web/src/harness/NestedHarnessStrip.test.tsx:58` — `dragButton` and the existing drag tests already simulate mouse-down, move, mouse-up, and click sequences against `document`; reuse that harness for the new regressions.

## Implementation steps

1. In `web/src/harness/useNestedStripReorder.ts`, change `consumeSuppressedClick` to take the click event's `detail` as a number, always clear `suppressClickRef`, and return `true` only when the flag was armed and `detail` is non-zero. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/harness/NestedHarnessStrip.tsx`, pass the child open button's click event `detail` into `consumeSuppressedClick`. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/harness/NestedHarnessStrip.test.tsx`, update the post-drag click simulations that assert suppression (release-over-source and Escape-cancelled cases) to fire the click with `detail: 1`, and add regressions: a committed drag released outside the source button (mouse-up on `document.body`) sends its one sibling reorder and a following detail-0 click on a child open button with no intervening mouse-down opens that child exactly once; plus the same detail-0 opening after an Escape-cancelled drag released outside. Build with `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/tabs.md` in the dragging section: after a drag in the nested harness strip, a following mouse click is still suppressed, but a keyboard or assistive activation of a child open button opens that child rather than being consumed as the drag's click. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The nested harness strip's child open buttons are native buttons; keyboard Enter/Space and assistive-technology activation produce detail-0 clicks. Those activations must open the child exactly once, with no visual change.
2. Mouse behavior is unchanged: a click that completes a started drag (released over the source button, or after Escape-cancel) is still swallowed, and a sub-threshold click still opens.

## Tests

- `web/src/harness/NestedHarnessStrip.test.tsx` — update the release-over-source suppression test (`suppresses the click-open after a committed drag released over its own open button`) and the Escape test (`sends nothing on Escape mid-drag, clears the preview, and suppresses the following click`) to fire the post-drag click with `detail: 1`; both must still not open (Requirements 2).
- `web/src/harness/NestedHarnessStrip.test.tsx` — new regression: committed drag released outside the source button sends one reorder, then a detail-0 click with no intervening mouse-down opens the child exactly once (Requirements 1, 3, 4). This fails against the current hook, which consumes that click.
- `web/src/harness/NestedHarnessStrip.test.tsx` — new regression: Escape-cancelled drag released outside, then a detail-0 click opens the child exactly once (Requirements 1, 3).

## Out of scope

- Changing which drag endings arm suppression, the drag threshold, preview, or reorder intent logic in `useNestedStripReorder`.
- Any change to the parent open button, close buttons, or the main tab strip's drag handling.
- User or developer documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` after each implementation step; all lint, typecheck, and related tests must pass.
- Manual check: in the nested harness strip, drag a child to a new slot and release outside the strip, then focus a child open button (for example the dragged child, which keeps focus) and press Enter — the child opens on that first activation; repeat after an Escape-cancelled drag. Failure mode: the first keyboard activation does nothing and only a second press opens the child.
