# Name the shared folder in the task modules guideline

**Complexity: 1/10** — ~1 added line, 1 edited file, 3 requirements (p=3.00)

## Goal

The task modules guideline tells authors where to put guidance that several tasks share, but it leaves out one of the places the agent guidance spec allows. An author who trusts the list could crowd everything into one file, or pick a folder name whose files the task picker then lists as tasks. This change completes the list and links it to the spec that owns the rule.

## Requirements

1. The guideline names a `shared/` folder beside `shared.md` as a place for guidance that one folder's tasks share (work item: "omits the shared folder that the agent guidance spec and the task listing also allow").
2. The guideline links to the “Shared instruction templates” section of `product/specs/agent-guidance.md` and says that section owns the rule (caller instruction: "which owns the rule, so the two can't drift apart").
3. The guideline still says that a `shared.md` inside a module serves only that module's files (caller instruction: "Keep the distinction the bullet makes now").

## Design decisions

- **Only the second bullet under “When to use a module” changes** in `ai/guidelines/task-modules.md`. That bullet is the one place the guideline says where shared guidance goes.
- **The folder is offered on the spec's terms.** Repository-wide guidance goes in `ai/shared/`, and guidance for one folder's tasks can sit beside them in either form. See [Assumptions](#assumptions) 1.
- **The link is a Markdown link relative to the guideline,** like the guideline's existing links to specs.

## Preserved behavior

None found

## Assumptions

1. The spec allows both forms: `product/specs/agent-guidance.md:9` `as `shared.md` or in a `shared/` folder`.
2. The task listing hides both forms: `src/tasks.ts:93` `const SHARED_NAMES = new Set(['shared.md', 'shared'])`.

## Existing functionality

1. A guideline link to the spec that owns its details: `ai/guidelines/task-modules.md:3` `[task picker spec](../../product/specs/task-picker.md#listing)`.

## Implementation steps

1. **Rewrite the bullet** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change, checked by reading. The listing behavior it describes is already covered in `src/tasks.test.ts`.

## Out of scope

- A spec edit. `product/specs/agent-guidance.md` already states the rule in full.
- Creating a `shared/` folder or moving any shared guidance.
- Any other bullet in the guideline.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not add a warning.
2. Read the bullet beside the “Shared instruction templates” section of `product/specs/agent-guidance.md`. Both must name `ai/shared/`, `shared.md`, and a `shared/` folder. A place that appears in only one of them means the edit is incomplete.
