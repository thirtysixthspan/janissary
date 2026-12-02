# Read feature backlog bullets when planning a feature
**Complexity: 2/10** — One executable prompt, three requirements, five verification scenarios (p=3.96).

## Goal

Make the feature planning task pick up items in the backlog’s bullet format and remove the correct item when its plan is ready.

## Requirements

1. “Each backlog item starts with a bullet.” Choose from top-level bullets in `## ready`, using the first ready item by default or the matching item for a named invocation.
2. “Each backlog item starts with a bullet.” Carry the opening bullet’s text as the title and any following description as the body.
3. “Respect the feature backlog format.” Remove the selected bullet and its description after plan promotion while preserving neighboring entries and headings.

## Design decisions

- Use the opening line of each top-level unordered bullet as the selection and title boundary. The repository shows both single-line bullets and entries with description on subsequent lines.
- Use the same item boundary for selection and removal, with surrounding blank lines kept outside the item.

## Preserved behavior

1. The task waits for confirmation before adding safeguards to the plan and avoids recording unconfirmed selections. Existing test: `asks the user which safeguards to put in the plan and waits for confirmation`.

## Assumptions

1. The backlog uses level-two status headings, as in `product/backlog/features.md:3` (`## ready`) and `product/backlog/features.md:7` (`## development`).
2. An item may have an unindented description on the following line, as in `product/backlog/features.md:27` (`* Expose role tools to ACP models as direct MCP tools`) and the text beneath it.

## Existing functionality

1. `ai/tasks/feature/plan-a-new-feature.md:43` uses the supplied text directly when the invocation matches no ready entry (`If no entry matches, the named text is itself the feature`).
2. `ai/tasks/feature/plan-a-new-feature.md:45` reports `No ready features` when the ready section has no entries and the invocation names none.
3. `ai/tasks/feature/plan-a-new-feature.md:214` promotes the plan before `2k. Remove the entry from the backlog` at line 222.
4. `scripts/plan-a-new-feature.test.mjs:6` exposes a `section` helper for checking required instructions in the executable prompt.

## Implementation steps

1. Update the feature planning task’s edit permission, Step 1 selection and entry boundaries, Step 2d slug source, and Step 2k removal. Run `$janissary/scripts/run.mjs check-diff`.
2. Add focused regression checks to the playbook’s existing test suite. Run `$janissary/scripts/run.mjs check-diff`.
3. Record the selection and removal rules in the Task Picker spec. Clarify the first-ready-bullet behavior in the existing product development workflow. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

No application interface changes.

## Tests

1. For requirements 1–2, extend `scripts/plan-a-new-feature.test.mjs` to check that selection starts from a ready bullet, distinguishes description text from the opening line, and retains the unmatched invocation fallback.
2. For requirement 3, check that the executable prompt removes the selected bullet and its body only after the plan is ready.

## Out of scope

Application code, plan drafting and review phases, and changes to the feature backlog itself.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Compare `ai/tasks/feature/plan-a-new-feature.md` and the Planning a new feature section of `product/specs/task-picker.md` with the actual `## ready` bullet and the multiline entry under `## deferred` in `product/backlog/features.md`. Use those shapes to walk through the Steps 1 and 2k rules for two ready entries, one with an unindented paragraph and an indented list. Confirm that the first entry is the default, the second is addressable by position, the indented list stays with its parent, and promotion removes only the selected entry. A missed bullet, orphaned continuation, or altered neighboring item or heading is a failure. Confirm that an empty ready section still stops an unnamed request and an unmatched named feature still leaves the backlog untouched.
