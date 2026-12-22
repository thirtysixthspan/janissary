# Anchor Codex badge identity to the recognized permission overlay

**Complexity: 2/10** — ~10 added lines in 1 file, 5 requirements (p=4.25)

## Goal

The Codex permission-prompt identity decides whether a redrawn approval overlay is the request the user already read or a new one that needs a badge. It currently starts at the last title-like line above the highlighted choice, so a request body line that resembles another overlay's title cuts off the request details above it. A changed command then shares the old identity and leaves a hidden caller quiet. Anchoring the identity to the overlay's own title keeps every visible request detail in the comparison.

## Requirements

1. "use the matching overlay family, highlighted option, and footer to select the title for prompt identity": the identity starts at the overlay title of a family whose first-option rule accepts the highlighted option, not at a later body line that resembles a title.
2. "a command request body that includes a line resembling a different overlay title": changing the command text above such a line produces a different identity.
3. "verify that the hidden caller badges on the first replacement capture after delivery": in the delegation flow, the first capture of the changed request after delivered input badges the tab.
4. "a redraw preserves its timer": a following redraw of that same request keeps the idle escalation timer.
5. "Preserve existing approval decisions": `detectCodexPermissionGate` results are unchanged.

## Design decisions

- Anchor on the live option: the last highlighted first option, the first confirm/cancel footer after it, and the last footer before it as the earlier overlay's boundary. This keeps stale scrollback overlays out, as the current last-option search does.
- Within that window, take the earliest line that is a title of a family whose `firstOption` accepts the highlighted option's text. The real overlay title is the first title in the overlay, so request body lines below it stay inside the identity.
- Leave `detectCodexPermissionGate` and `matchesFamily` untouched so approval decisions cannot change.

## Preserved behavior

1. A Codex request redrawn with different surrounding output above the title keeps its identity and stays quiet, and a different command badges; pinned by `codex badges a different request after delivered input even when the choices match` in `src/harness/busy-status.test.ts`.
2. Codex approval overlays are recognized and rejected exactly as before; pinned by `does not match a resolved overlay sitting above codex’s live composer` in `src/harness/codex-permission-gate.test.ts`.

## Assumptions

1. `src/harness/codex-permission-gate.ts:96` selects the title with `lines.findLastIndex((line, index) => index < option && CODEX_FAMILIES.some((family) => family.title(line)))`, which is the defect.
2. `src/harness/busy-status.ts:99` compares `permissionPromptIdentity(text, harnessName)` across captures to decide whether an unanswered prompt is new.

## Existing functionality

1. `selectedFirstOptionText` and `isConfirmCancelFooter` in `src/harness/codex-permission-gate.ts` already identify the highlighted option and footer; the new selection reuses them.
2. `replacementPrompts` in `src/harness/busy-status.test.ts` and its delegation harness provide the badge-after-delivery test flow to reuse.

## Implementation steps

1. In `codexPermissionPromptIdentity` in `src/harness/codex-permission-gate.ts`, compute the highlighted option text, bound the search by the last footer above the option, and choose the earliest title whose family accepts that option text. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add tests (below). Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/codex-permission-gate.test.ts`: a command overlay whose body includes a line `Would you like to make the following edits?` yields different identities when only the command above that line changes; surrounding output above the title does not change the identity.
- `src/harness/busy-status.test.ts`: in the delegation flow, the same fixture badges on the first changed-command capture after delivered input, and a redraw keeps the same idle escalation.

## Out of scope

- OpenCode identity and run-registry lookups, which are separate backlog entries.
- Overlays whose header is entirely clipped out of the capture.

## Verification

Run `npm --silent run check:diff -- --quiet`; the new tests fail against the old title selection and pass with the fix.
