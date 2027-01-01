# Test the collapse button's chevron direction

**Complexity: 1/10** — 0 production lines, 0 production files, 4 requirements, 3 scenarios (p=3.22)

## Goal

Pin the rendered chevron on the question panel's collapse button so a reversed icon cannot ship behind a correct label. The expanded panel must show the up chevron and the collapsed panel the down chevron, matching the button's own "Roll up question" and "Roll down question" labels.

## Requirements

1. While the panel is expanded, the collapse button renders the up chevron. Source: the backlog entry "No test checks that the collapse button shows the up chevron when expanded and the down chevron when collapsed."
2. While the panel is collapsed, the collapse button renders the down chevron. Source: the same backlog entry.
3. After expanding again, the button returns to the up chevron. Source: the same backlog entry, which names both states of the one button.
4. The direction is stated in the question panel spec as user-visible behavior. Source: the same backlog entry, whose evidence names the rendered icon as the unchecked result.

## Design decisions

- Extend the existing `rolls the panel up and down with the chevron button` case in `web/src/shared/questions/QuestionPanel.test.tsx` instead of adding a separate case, so the icon assertions run in the same toggle cycle that already proves the label, `aria-expanded`, `title`, and wrapper display change together.
- Assert the rendered Font Awesome glyph through the button's `svg[data-icon]` value (`chevron-up` and `chevron-down`), following the neighboring tests that read `data-icon` from rendered buttons. This rejects a swapped ternary in the header and a swapped name mapping in the icon registry, while a safe refactor that keeps the same glyphs still passes.
- Change no production code: the header already chooses `rollUpIcon` while expanded and `rollDownIcon` while collapsed, and the registry already maps those names to `faChevronUp` and `faChevronDown`.
- State the direction in prose in the "Question panel" section of `product/specs/agent-questions.md`, with no file paths or code details.

## Preserved behavior

1. Collapsing hides the form wrapper and expanding restores it, with the button's accessible name, `aria-expanded`, and `title` tracking the state. A regression that broke any of those must still fail. Pinned by `rolls the panel up and down with the chevron button` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. Text typed before collapsing is still there after expanding. Pinned by `keeps a half-typed ask answer through a collapse and expand` in `web/src/shared/questions/QuestionPanel.test.tsx`.
3. A replacement question opens full after a collapsed one. Pinned by `shows a replacement question full with its starting focus, and the first question full on return` in `web/src/shared/questions/QuestionPanel.test.tsx`.

## Assumptions

1. The header picks the icon from the collapsed flag, at `web/src/shared/questions/QuestionPanelHeader.tsx:24`, `collapsed ? rollDownIcon : rollUpIcon`.
2. The registry maps the semantic names to the chevrons, at `web/src/shared/icons.ts:20`, `faChevronUp as rollUpIcon`, and at `web/src/shared/icons.ts:21`, `faChevronDown as rollDownIcon`.
3. The rendered Font Awesome svg carries the glyph name in `data-icon`, as neighboring button tests assert, for example `svg[data-icon="chevron-up"]` for `faChevronUp`.

## Existing functionality

1. The presentational header row that renders the one collapse button, at `web/src/shared/questions/QuestionPanelHeader.tsx:11`, `export function QuestionPanelHeader`.
2. The central icon registry that maps semantic names to Font Awesome glyphs, at `web/src/shared/icons.ts:20`, `faChevronUp as rollUpIcon`.
3. The existing collapse toggle case that renders the real panel and clicks the button both ways, at `web/src/shared/questions/QuestionPanel.test.tsx:1142`, `rolls the panel up and down with the chevron button`.

## Implementation steps

1. Extend `rolls the panel up and down with the chevron button` in `web/src/shared/questions/QuestionPanel.test.tsx`: assert the button's svg is `chevron-up` while expanded, `chevron-down` after collapsing, and `chevron-up` again after expanding. Leave every existing assertion in that case unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.
2. In the "Question panel" section of `product/specs/agent-questions.md`, add one sentence stating that the button shows an up chevron while the panel is expanded and a down chevron while it is collapsed. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/questions/QuestionPanel.test.tsx`, `rolls the panel up and down with the chevron button`: expanded shows `chevron-up` (Requirement 1), collapsed shows `chevron-down` (Requirement 2), and re-expanded shows `chevron-up` (Requirement 3). Each assertion names the exact `data-icon` value, so swapping the icons in the header ternary or in the registry mapping fails the case (*Asserts the specific result*, *Rejects a wrong implementation*).

## Out of scope

- Any change to the header, the icon registry, or the collapse behavior itself.
- Panel fit sizing, Tab-loop, and Escape handling for the collapsed bar, which the completed feature plan assigned to later subplans.
- User or developer documentation under `documentation/`; no help page describes this icon.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm the new assertions reject a wrong implementation by reading the toggle case: while expanded it requires `chevron-up` and while collapsed `chevron-down`, so swapping `rollUpIcon` and `rollDownIcon` in either the header or the registry would fail the case, and restoring them passes it again. The change has failed if either state asserts only that some svg is present.
