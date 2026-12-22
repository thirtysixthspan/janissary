# Preserve OpenCode request details when excluding sidebar content from its badge identity

**Complexity: 2/10** — ~25 added lines in 1 file, 5 requirements, 4 scenarios (p=4.47)

## Goal

The OpenCode permission-prompt identity decides whether a redrawn prompt is the request the user already read or a new one that needs a badge. It currently cuts every row at its first run of eight spaces to drop opencode's sidebar, which also drops any request detail after internal spacing in a command or path. Two different requests can then share an identity and leave a hidden caller waiting without an unread flag or escalation. Excluding the sidebar by the panel's column layout keeps every visible request detail in the comparison.

## Requirements

1. "use the active panel's structure to exclude sidebar content while preserving internal spacing and visible request details": the identity cuts panel rows at the sidebar's column, not at a run of spaces, so a detail after eight or more spaces stays in it.
2. "cover a request detail that changes after a run of eight spaces and badges immediately after delivery": in the delegation flow, the first capture of such a changed request after delivered input badges the tab.
3. "vary only the sidebar and confirm that an unchanged request keeps its read state": a sidebar-only redraw of a read request stays quiet.
4. "and timer": a sidebar-only redraw of an unread request keeps its idle escalation.
5. "Keep the existing permission and Web Search detection rules": `detectOpencodePermissionGate` is unchanged.

## Design decisions

- The sidebar column is the leftmost start column of a non-blank row, between the title and the option row (or last Web Search choice), whose text begins right of the end of the title's own text. opencode paints the sidebar in its own column, so a row with only sidebar text starts there, while request rows are indented a few columns at most.
- Columns are measured after the panel border, so every panel row shares the same origin.
- When no sidebar-only row is visible, the rows are kept whole. A sidebar redraw may then re-badge, which is preferred to hiding a changed request.
- The option row keeps its existing slice through `Reject`, taken from the uncut row.
- The Web Search title is matched by prefix, as the detector already does, so a sidebar on its row does not lose the title.

## Preserved behavior

1. An OpenCode request redrawn with different sidebar text keeps its identity and stays quiet, and a different file badges; pinned by `opencode badges a different request after delivered input even when the choices match` in `src/harness/busy-status.test.ts`.
2. OpenCode permission and Web Search prompts are detected as before; pinned by the `detectOpencodePermissionGate` suite in `src/harness/opencode-permission-gate.test.ts`.

## Assumptions

1. `src/harness/opencode-permission-gate.ts` built the identity with `.split(/ {8,}/u, 1)[0]`, which is the defect.
2. `src/harness/busy-status.ts:99` compares `permissionPromptIdentity(text, harnessName)` across captures to decide whether an unanswered prompt is new.

## Existing functionality

1. `isTitleLine` and `isOptionRow` in `src/harness/opencode-permission-gate.ts` anchor the panel and are reused.
2. The delegation harness and `replacementPrompts` in `src/harness/busy-status.test.ts` provide the badge-after-delivery flow to reuse.

## Implementation steps

1. In `src/harness/opencode-permission-gate.ts`, add `panelBody`, `indentOf`, and `sidebarColumn`, and rebuild `opencodePermissionPromptIdentity` to cut rows at the sidebar column. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add tests (below) and update the harness spec. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/opencode-permission-gate.test.ts`: a detail after eight spaces changes the identity; a sidebar-only change does not; the captured sidebar layout crops to the panel rows; the Web Search question's identity; no prompt gives an empty identity.
- `src/harness/busy-status.test.ts`: in the delegation flow, a sidebar-only redraw stays quiet, a changed detail after eight spaces badges on the first capture after delivery, and a following sidebar redraw keeps the idle escalation.

## Out of scope

- Captures so narrow that the request is cropped before it reaches the detector.
- Run-registry outstanding lookups, a separate backlog entry.

## Verification

Run `npm --silent run check:diff -- --quiet`; the new tests fail against the eight-space split and pass with the fix.
