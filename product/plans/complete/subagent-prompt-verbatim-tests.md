# Prove that the subagent prompt keeps the whitespace of its task text and context

**Complexity: 1/10** — no production lines or files, 3 requirements, 3 test scenarios (p=3.07)

## Goal

"The subagent prompt tests that promise verbatim text use fixtures that trimming would leave unchanged." A change that trims the task text or the context would pass the whole suite, and subagents would then receive altered text while the test titles still say it is passed through verbatim. This change gives those tests fixtures that trimming or collapsing whitespace would alter. It changes tests only.

## Requirements

1. A test fails when the prompt alters whitespace in a task file's text ("a task text and a context that start or end with whitespace, compared with a literal expected prompt").
2. A test fails when the prompt alters whitespace in the context ("a task text and a context that start or end with whitespace, compared with a literal expected prompt").
3. A test fails when the prompt alters whitespace in an inline assignment ("a version that trims or collapses whitespace passes both tests").

## Design decisions

- **Strengthen the two tests that already make the promise.** Both keep their titles. New cases beside them would repeat the same path through the function.
- **Compare whole prompts with literals.** The test never builds its expected text with `subagentTaskPrompt`, so a change inside that function can't alter both sides. An exact comparison also covers the order and presence checks it replaces.
- **State the lead-in once in the test file.** The two exact tests already repeat it, and a third would need another copy. A literal constant in the test keeps the expected value independent of the source.
- **Use a workspace task for the ordering test.** Its prompt has no note about absolute paths, which has its own exact test.

## Preserved behavior

1. A task outside the workspace must never lose its absolute path line or the note before it. Pinned by "says the files beside a task named by its absolute path may not open, then names the path directly above the text" in `src/subagent/primer.test.ts`.
2. A run with no context must never gain text after its task text. Pinned by "names a task inside the workspace by its workspace-relative path" in `src/subagent/primer.test.ts`.

## Assumptions

1. The spec already promises this behavior: `product/specs/subagent.md:57` "The task text follows verbatim, then the optional context verbatim."
2. The source already keeps it, so no production change is needed: `src/subagent/primer.ts:35` `inline ? task.taskText : taskSection(`.
3. The attempt tests can't catch the fault, because they build their expected prompt with the function under test: `src/subagent/attempt.test.ts:151` `const taskPrompt = subagentTaskPrompt(`.

## Existing functionality

1. The ordering test to strengthen: `src/subagent/primer.test.ts:93` `orders the lead-in, task text and context verbatim`.
2. The inline test to strengthen: `src/subagent/primer.test.ts:126` `places an inline assignment verbatim and only once, with no task path`.

## Implementation steps

1. **Strengthen the fixtures and the comparison.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - In `src/subagent/primer.test.ts`, hold the literal lead-in in a constant and use it in the exact prompt tests.
   - Give the ordering test a task text and a context with whitespace at both ends, line breaks, and repeated whitespace inside. Compare the whole prompt with a literal.
   - Give the inline test an assignment of the same kind.

## Tests

- `src/subagent/primer.test.ts`, "orders the lead-in, task text and context verbatim": the exact prompt for a task text and a context with whitespace at both ends (requirements 1 and 2).
- `src/subagent/primer.test.ts`, "places an inline assignment verbatim and only once, with no task path": the exact prompt for an assignment with whitespace at both ends (requirement 3).

## Out of scope

- Any change to `src/subagent/primer.ts` or to a spec.
- The attempt tests, which check that the prompt reaches the record and the provider, not how it is built.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In `src/subagent/primer.ts`, trim the task file's text, then the inline text, then the context, one at a time. Run `src/subagent/primer.test.ts` each time. The ordering test must fail for the first and third, and the inline test for the second. A passing run means a fixture is still too weak. Restore the source after each one.
