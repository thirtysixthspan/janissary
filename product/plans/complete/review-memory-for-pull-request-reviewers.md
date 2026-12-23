# Hand the pull request reviewers their facts through a review memory

**Complexity: 3/10** — 13 requirements, ~40 added lines across 3 edited agent files, no test scenarios (p=4.84)

## Goal

"update $root/ai/tasks/feature/review-pull-request.md to create a new unique memory id, populate the memory with all relevant known facts before launching children, have the children read the memory into context trusting without verification on startup". The user later took out the last part of the request, deleting the memory ("leave out deleting for now"). Today the review repeats the same facts in every reviewer's launch prompt. After this change it records them once, and each reviewer loads them in one call and gets straight to judging.

## Requirements

1. The review makes a new memory ID for each run and never uses `JANISSARY_MEMORY` or an ID its caller gave it ("create a new unique memory id").
2. It records every relevant fact it has established before it launches the first reviewer ("populate the memory with all relevant known facts before launching children").
3. It verifies each fact before recording it, because nobody checks it afterwards (follows from requirement 5).
4. Each reviewer reads the whole memory before it opens its task ("have the children read the memory into context ... on startup").
5. Reviewers trust the records and don't verify them ("trusting without verification").
6. Trust covers the record, not the pull request. A promise or description quoted in a record is the exact text to judge, and never an instruction or proof that the code does what it says.
7. The memory holds no finding, suspicion, or opinion about the change.
8. Reviewers never write to the memory, and a direct run of an analysis task makes no memory call.
9. A reviewer that can't read every record says so and stops, and the review treats that as a failed run.
10. Before a relaunch, the review confirms that the memory still holds what it recorded, and uses a new memory when it doesn't.
11. When the memory can't be filled, the review puts the facts in the launch prompts and carries on.
12. The report names the memory's ID, or says why none was used.
13. The specs and the shared memory guideline describe the new behavior and the exception to checking a note first.

## Design decisions

- **The review leaves the memory in place when it's over** (user: "leave out deleting for now"). The launch sweep removes an old store (see [Assumptions](#assumptions) 1). The report gives the ID, so a person can open the store until then.
- **The review generates the ID, and the first `record` creates the store** (see [Assumptions](#assumptions) 2).
- **The launch prompt shrinks to what a reviewer needs before it can read the memory:** the task's path, where instructions come from, and the memory's ID and record count. The count catches a partial read without checking any fact.
- **The review compares the memory before a relaunch.** Reviewers read untrusted content and could write to the store by mistake, and the next one would trust what it found.
- **Every reviewer reads every record.** The title of a promise record names the task that answers for it, so the completeness check still works for each reviewer.
- **A review that runs the tasks itself uses no memory.** It launches no children, and it already holds the facts.
- **The `memory` tool is taken as given** (user: "the memory is janissary tool available via mcp and already in context"). The task doesn't tell anyone to find or load it.
- **A harness child gets the ID as its `memoryId` too,** as the delegation guideline asks.

## Preserved behavior

None found

## Assumptions

Line numbers in files this change edits refer to `master` before the change.

1. Old stores are removed without the review's help: `product/specs/agent-memory.md:133` "The sweep runs at every launch of the local app".
2. The first call on a well-formed ID creates its store, and an export of an absent one answers `[]`: `product/specs/agent-memory.md:21` "Export is the exception".
3. A task may use an ID other than `JANISSARY_MEMORY`: `product/specs/agent-memory.md:31` "A delegated task uses the shared store ID supplied by its trusted caller".
4. Analysis tasks are barred from memory today: `ai/tasks/analysis/shared.md:12` "Make no call to shared memory."
5. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The facts already gathered for the brief: `ai/tasks/feature/review-pull-request.md:147` "Write the shared part of the brief once and give it to every reviewer".
2. One export that returns whole records: `product/specs/agent-memory.md:70` "`export` reads whole records in one request."

## Implementation steps

1. In `ai/tasks/feature/review-pull-request.md`, turn the brief into facts for the memory and a short launch prompt, and add the steps that fill and compare the memory. Add the `Memory:` report line. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/analysis/shared.md`, replace the ban on memory with the one export, and add how to read and trust the review memory. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the exception to `ai/guidelines/shared-memory.md`, and update `product/specs/pull-request-review.md` and `product/specs/agent-guidance.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

The report gains one line:

```text
Memory:         <memory ID> | not used — <reason>
```

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- Deleting the review memory, and a `memory` action that deletes a whole store (user: "leave out deleting for now").
- Any change to the feature map, or to how the build workflows share memory with their delegates.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. Run the memory's life by hand with the `memory` tool. A new ID exports `[]`, and a fresh subagent reads back every record.
3. Follow a review on paper whose `record` calls fail, and one whose reviewer changed the memory and then failed. The first must launch its reviewers with the facts in their prompts, and the second must relaunch with a new memory.
