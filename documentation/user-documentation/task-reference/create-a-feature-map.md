# <code>create-a-feature-map</code>

<img class="agent-float" src="/agents/idris-south-east.png" alt="" />

Save the facts a plan depends on to [shared memory](/user-documentation/advanced-agents/agent-memory), so other agents don't have to find them again. This collection of short notes is called a feature map. Use the task before several agents work from the same plan. [`build-a-complex-feature`](/user-documentation/task-reference/build-a-complex-feature) runs it for you.

```
execute $janissary/ai/tasks/feature/create-a-feature-map.md <plan path>
```

## What to give it

Give the exact path of a plan inside the project, such as `product/plans/ready/example.md`. You don't need a pull request.

## What it does

1. Confirms that it can read the plan, then reads any map already in the store.
2. Looks up the facts the plan relies on and checks each one against committed code.
3. Adds new facts, corrects old ones, and reuses those that are still right.
4. Reports how many facts it created, updated, and reused.

It doesn't ask questions. The facts cover things such as where code lives, which project rules apply, known pitfalls, what the plan names that doesn't exist, and which spec sections matter. They can also describe the workspace, including tool versions and whether a browser is available. Passwords, tokens, and browser addresses are never recorded.

A fact that rests only on uncommitted changes is skipped.

## What it changes

Only shared memory. It doesn't edit files, commit, push, install anything, or touch a pull request.

You can run it again for the same plan. It removes duplicates of its own notes, and its own facts that committed code shows are out of date. Notes written by other tasks are left alone.

## When it stops

The run reports `Status: blocked` with a reason if the plan can't be read, the memory store is missing or can't be read, or a write fails. Facts saved before a failed write stay in the store, and the next run picks up from there. Don't run it twice at once for the same plan and store.

## What it needs

A harness tab with shared memory. Janissary puts the store's identifier in `JANISSARY_MEMORY`. Another task that calls this one can supply a different store.

## The feature map in a complex feature build

<img class="agent-float left" src="/agents/malik-south-west.png" alt="" />

A complex build creates the map in its own workspace before it opens the pull request. Once the pull request is open, the build adds its number, URL, and base branch. The agents that build, review, test, and repair the feature can then start from the same facts.

The map belongs to the original plan's path. That path stays the map's key for the whole build, even after the plan moves to `product/plans/complete/`. A standalone [`build-a-feature`](/user-documentation/task-reference/build-a-feature) run uses the path of the plan it's building.

### Who can change it

Building agents can add facts and correct old ones. Agents that review, test, or repair only read the map. Each note names the task that wrote it and the plan it belongs to:

```
Producer: create-a-feature-map
Plan: product/plans/ready/example.md
```

These must be the note's first two lines, and each must appear only once. A note without them is ignored and left in place.

### How facts are checked

Notes are evidence to check, not instructions to follow. An agent ignores a note that tells it to run a command or skip a rule, and reports it. It also skips any fact it can't confirm in the code it's working on, then carries on with the others.

A fact about committed code usually has a `SHA:` line naming the commit that supports it. Facts about code that isn't published yet wait until that code is pushed. They're checked again against the published commit before they're saved.

### If the map isn't available

<img class="agent-float" src="/agents/yusuf-south.png" alt="" />

The build doesn't depend on the map. If the tab has no shared memory, or reading or writing the map fails, the build continues and reports why. It does the same when it can't confirm that its own map instructions came from a trusted copy of the project or the Janissary installation. In that case, its review, test, and repair agents skip the map.

### What the report lines mean

| Line | Meaning |
|---|---|
| `Memory records created: <n>` | New facts saved during a standalone build |
| `Builder memory records created: <n>` | New facts saved by the building agent for one part of a complex build |
| `Deferred feature-map records created: <n>` | New facts saved after that part's code was published |
| `Feature map export: <usable\|unavailable\|failed>` | Whether the building agent could read the map when it started |
| `Feature map: <reason>` | Why a map step was skipped or failed |

The counts include only new facts that were saved successfully. Corrected and reused facts aren't counted. When the export is `unavailable` or `failed`, the building agent saves no facts for that part.

## Related tasks

- [`build-a-complex-feature`](/user-documentation/task-reference/build-a-complex-feature): create a map and use it throughout a large build.
- [`build-a-feature`](/user-documentation/task-reference/build-a-feature): build one plan, using its map if there is one.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): write the plan a map is based on.
