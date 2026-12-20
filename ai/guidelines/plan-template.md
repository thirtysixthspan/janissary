# Plan Template

Every task that writes, decomposes, or revises a plan follows this template. Store the Markdown file according to the [plan storage rules](product-management.md#plan-storage) and use [natural line breaks](product-management.md#plan-and-task-formatting).

## File name

Keep each plan file name, including the `.md` extension, at 64 characters or fewer. This limit also applies to subplan files. Shorten a long title to its key words rather than truncating it mid-word. Do not rename existing plans to meet the limit.

## Title

One line describing the change, suitable for a pull request title.

## The complexity line

Put `**Complexity: N/10** — <one-line rationale naming what drives the number>` directly under the title and before the first section in a finished plan. A draft from `plan-a-new-feature.md` omits the line. A rating or improvement pass adds or updates it using the judgment method's 1–10 scale or the [quantitative task's formula](../tasks/planning/rate-plan-complexity.md).

## Sections

Include the required headings below in order as level-two headings in the plan. Include `UI design` only for a feature that adds or changes a user-facing surface. Require `Preserved behavior` in plans authored after that section was introduced. Do not backfill the section into preexisting plans in `ready/`, `complete/`, or `deferred/`.

### Goal

A short paragraph explaining the goal and why it matters, grounded in the feature text and the scope of delivery.

### Requirements

Number observable acceptance criteria with one behavior per item. Split combined behaviors. Quote the feature text or settled answer each comes from. Include promised empty, duplicate, error, and boundary cases.

### Design decisions

Use one implementation decision per bullet. Ground each in feature text, existing behavior, or a settled user answer. When a decision depends on an assumption, explicitly link the specific entry in `Assumptions`. Use the decisions to guide the sections that follow.

### Preserved behavior

Number one entry per behavior. State what must continue, the specific regression that must never occur, and the name of one representative existing test that pins the behavior and must keep passing. Decomposition tracks those entries as requirements. Keep them out of the plan's `Requirements` section. For a behavior with no existing test, omit it here and add a requirement to write that test. Use exactly `None found` when reconnaissance finds no behavior to preserve. Expand vague statements such as “keep X working” or “reuse Z” into concrete assertions.

### Assumptions

Number settled assumptions, one per item, with `path:line` and a quoted identifier or code fragment. Use facts settled by the code, specs, or user answers. Resolve open decisions in planning. Implementers must use the assumptions as settled inputs.

### Existing functionality

Number one existing mechanism per item and say where it can be reused. Anchor it in code, spec, or component with `path:line` and a quoted identifier or code fragment. A single `None found` is sufficient if reconnaissance finds no precedent.

### Implementation steps

Describe landing order in prose. Name modules, functions, types, contracts, new code locations, and what each step extends or replaces. Keep each checkpoint green and server and client contracts aligned. Every implementation step names `$janissary/scripts/run.mjs check-diff` as its build command, and each subplan's own file list must make its commit pass. Give observable examples such as transcripts, errors, or UI sketches. Leave implementation code, including function bodies, JSX, CSS, and paste-ready types, to the implementer.

### UI design

Include this section when a feature adds or changes something a user sees or operates through any channel. Number the affected surfaces. Describe placement, layout, interactions, focus, empty/loading/busy/failed/disabled/overflow states, key bindings, accessibility, and the existing component or style to match, as applicable. Follow [React code organization](react-code-organization.md) for client placement and [Architecture principles](architecture-principles.md) §1 for server ownership.

### Tests

Follow [Testing practices](testing-practices.md#planning-and-verifying-changes) for test files, scenarios, and documentation-only plans.

### Out of scope

Record excluded behavior, behavior outside the scope of change, and deliberately deferred migrations.

### Verification

Follow [Testing practices](testing-practices.md#planning-and-verifying-changes) for the diff check and concrete manual verification.
