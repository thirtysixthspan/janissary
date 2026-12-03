# Centralize testing practices and remove coverage of shipped agent guidance

**Complexity: 1/10** — 0 production lines, 0 production files, and no application behavior changes (p=1.578)

## Goal

Give contributors one place to find testing practices. Editing shipped agent instructions, playbooks, and personas should require a review of the change, without coupling those files to automated assertions.

## Requirements

1. “remove all tests covering files in /ai.”
2. “create a /ai/guidelines/testing-practices.md guideline that centralizes all testing guidance extant in /ai.”
3. “add a prohibition against adding test coverage of /ai.”

## Design decisions

- Delete suites that exist to verify shipped agent guidance. Remove the `ai/` assertions from mixed suites and use fixtures where runtime tests need tasks, personas, or an installation directory. This follows assumption 1.
- Put shared test selection, authoring, and verification rules in the testing guide. Link to those rules from feature guidelines and task playbooks. Keep task-specific commands and sequencing at their point of use.

## Preserved behavior

1. Remote agent resolution reads the task in the selected clone without taking the task of the same name from the main directory. The test `prefers a clone task by basename over the main task` verifies this in the remote resolver suite.
2. Persona loading extracts the role directive and body without treating the directive as prompt text. The test `parses the role directive and body` verifies this in the persona suite.

## Assumptions

1. A scratch project's `ai/` layout is a runtime input. The repository's `ai/` tree holds shipped guidance. See `src/tasks.test.ts:11`, `path.join(base, 'ai', 'tasks', path.dirname(name))`.

## Existing functionality

1. Remote resolution tests already build scratch task trees. See `src/remote/serve-agent-resolution.test.ts:20`, `function tree`.
2. Persona tests already write scratch prompts. See `src/personas.test.ts:10`, `function writePersona`.

## Implementation steps

1. Remove shipped-content checks from the script suites, persona suite, root suite, and tab plugin documentation suite. Use scratch inputs for remote resolution, monitor manager, and sandbox coverage. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Consolidate testing practices across the `ai/` guidelines and playbooks. Record the coverage boundary in `product/specs/testing.md`, then promote this plan and remove the completed issue. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

No application UI changes.

## Tests

For requirement 1, rerun the existing runtime tests for remote resolution, personas, monitors, and sandbox access with local fixtures. Requirements 2 and 3 concern contributor guidance and are verified by review.

## Out of scope

Changes to application code, CI selection, or coverage thresholds.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Review `ai/guidelines/testing-practices.md` and the linked workflows to confirm the guide owns the shared testing rules and prohibits automated coverage of the shipped `ai/` tree. Read the remaining task, persona, and sandbox tests to verify they use scratch inputs, with no assertion against a shipped prompt or its existence.
