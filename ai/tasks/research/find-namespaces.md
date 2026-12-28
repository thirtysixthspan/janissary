# Find Namespaces

Find related files under `src/` that share a prefix and belong in a namespace directory. Skip groups too small to start a new namespace. Record each remaining new group in `product/backlog/technical-debt.md` under `## development` if it can move now or `## deferred` if a blocker prevents the move. Every entry names [`improve-namespacing.md`](../hygiene/improve-namespacing.md) as the task to run once the group is ready.

The goal is the same as `improve-namespacing.md`: a group like `src/acp-loop.ts`, `src/acp-manager.ts`, `src/acp-runner.ts` reads better as `src/acp/loop.ts`, `manager.ts`, `runner.ts`, because the directory carries the namespace and each filename drops the redundant prefix. The difference is the output. That task performs one move per run and verifies it. This task performs no moves at all. It writes down the candidates it found, with enough detail that whoever picks one up can go straight to the move without re-surveying the tree.

Edit only `product/backlog/technical-debt.md`. Append new entries to `## development` and `## deferred` as appropriate. Leave all existing entries and other sections untouched.

Read `ai/shared/agents.md` in full and follow the “No AI attribution” and “Run autonomously” sections at this point.

Do the steps below **in order**. Do not skip steps. Do not invent your own process.

---

## Background — what makes a namespace worth logging

A shared prefix groups related files in a directory listing. As the directory grows, it gets harder to see which files belong together, and each new file has to repeat the prefix to stay beside its siblings.

Two things follow from that:

- **A cluster is only debt if the files really are one concern.** Three files that start with the same word by coincidence are not a namespace. `src/git-status.ts` and `src/github-api.ts` share four letters and nothing else. Read enough of each file to be sure the group holds together before you log it.
- **Record blockers when you find them.** A deferred entry tells the next reader what prevents the move and what needs to change before they can run the hygiene task.

Search `src/` recursively. Identify each group by its immediate parent directory (`<base>`) and the leading filename prefix (`<prefix>`). For example, `src/acp/command-*` targets `src/acp/command/` and `src/shell/command-*` targets `src/shell/command/`. Count and evaluate them separately. The hygiene task also supports web namespaces, but this research task reads `web/src/` only to count importers.

---

## Step 0 — Prepare the workspace

1. `git checkout master` and `git pull origin master`.
2. Confirm a clean starting point with `git status`.

Read `ai/shared/agents.md` in full and follow the “The working tree must be clean” section at this point.

---

## Step 1 — Load the existing backlog

Read `product/backlog/technical-debt.md` in full. Include older entries even when their format differs from the Change Items this task writes.

Collect every existing bullet from all sections into one list. This is your dedupe set. Match entries by parent and prefix, using the source paths or target directory to identify the group. Skip a group already logged anywhere in the file, even worded differently. A matching prefix in another directory is a separate group. If a different proposal conflicts with a new group's move, record the conflict as a blocker.

---

## Step 2 — Survey the tree

List source files and directories at every depth under `src/`:

```bash
find src -type f \( -name '*.ts' -o -name '*.tsx' \) ! -name '*.test.ts' ! -name '*.test.tsx' -print
find src -type d -print
```

Use only filenames containing a hyphen. Take the text before the first hyphen in the filename and count files by `<base>/<prefix>`. Count each distinct pair once in the Step 7 report, before filtering. For example, `src/remote/widget-loop.ts` and `src/remote/widget-tools.ts` would both count toward `src/remote/widget`. A bare entry such as `src/remote/widget.ts` does not count toward the threshold. Consider these groups:

- **New namespace.** At least **3** matching sibling sources and no `<base>/<prefix>/` directory yet. Skip smaller groups as “Too small for a new namespace”. Recheck the count after excluding unrelated siblings.
- **Existing namespace.** At least **1** matching sibling source where `<base>/<prefix>/` already exists and holds clearly related code.

For every candidate, list the exact files. Run the second command only if the target directory exists:

```bash
find <base> -maxdepth 1 -type f \( -name '<prefix>-*.ts' -o -name '<prefix>-*.tsx' -o -name '<prefix>.ts' -o -name '<prefix>.tsx' -o -name '<prefix>.test.ts' -o -name '<prefix>.test.tsx' \) -print
ls <base>/<prefix>/
```

Include each selected source's colocated tests, checking both extensions. A related bare `<base>/<prefix>.ts` or `.tsx` becomes `<base>/<prefix>/index.ts` or `index.tsx` with any companion tests renamed to `index.test.ts` or `index.test.tsx`. Record whether a bare entry exists.

Read enough of each file to identify the shared concern. Exclude unrelated siblings and their tests. For example, `block.ts`, `line.ts`, `example.ts` and `protocol.ts` moved from `src/acp/command-*` into `src/acp/command/` because they handle commands in agent replies. `command-path.ts` and its test stay in `src/acp/`, outside that group, because it resolves the executable used to launch the agent.

---

## Step 3 — Identify blockers

Skip coincidental matches and groups already in the Step 1 dedupe set. If a new namespace has fewer than 3 related prefixed sources, report it only under `Skipped` in Step 7 as “Too small for a new namespace”. Drop it from both backlog lists even if another blocker applies. An existing namespace can receive a single related source.

Check every remaining group for all of these blockers:

1. **A name collision.** Compare every destination, including tests and any bare entry, against the other destinations and the contents of `<base>/<prefix>/`.
2. **The move would need a logic edit.** A namespace move only relocates files and rewrites import path strings. Identify any required changes to behavior, exports, or signatures.
3. **`src/controller.ts` is one of the files that would move.** It is the biggest and riskiest file in the tree. A group that would relocate it is blocked. A group that controller merely *imports* is fine.
4. **A config or build file hard-codes an exact old path.** Glob patterns like `src/**/*.ts` already cover subdirectories and need no change. A literal filename does not. Check the ones that could carry a path:

   ```bash
   rg -n -F '<prefix>' package.json tsconfig.json vitest.config.ts eslint.config.mjs knip.json fta.json scripts
   ```

   Only a literal path to a file in this group's move list blocks it. Check the parent directory and any bare entry. Ignore globs, unrelated strings and paths to other groups.

5. **A conflicting backlog proposal.** Identify the existing item and the files both changes would affect.

For each new group, record every blocker. Assign blocked groups to `## deferred` and groups with no blockers to `## development`. Record the parent, prefix, source and test counts, whether the target directory and bare entry exist, and roughly how many other files import the group. Search for the prefix across both trees:

```bash
rg -n -F '<prefix>' src web/src -g '*.ts' -g '*.tsx'
```

Count each outside file once if an import, export, require or mock path resolves to a selected file, including the bare entry. Resolve relative paths from the importing file and exclude matches in other groups.

If both lists are empty, verify the working tree is clean and go straight to Step 7. Report that there was nothing to commit or push.

---

## Step 4 — Write each entry

Read `ai/guidelines/backlog.md` in full and follow the “Item types” section at this point. Write each cluster as a Change Item, with exactly the fields that type names and nothing added.

- **Description.** Name the qualified prefix (`<base>/<prefix>-*`) and the exact target directory (`<base>/<prefix>/`).
- **Change plan.** Name the files that move and give the counts of prefixed sources and colocated tests. State whether a bare entry exists and whether the target directory already exists. If it does, describe its contents and why the files belong beside them. Give the approximate number of outside files that need import path changes. End with the trigger sentence below.
- **Reason.** Say what the cluster is, so the reader can tell it is a real concern and not a prefix coincidence, and what the flat layout costs. That cost is navigability and the drag on every future file added to the concern, never a correctness problem, so do not claim one.
- **Change risks.** Say what the move could break. For a deferred entry, identify each blocker with the specific paths or proposal involved and explain what must change before the move can proceed.

The trigger sentence takes this form, verbatim:

```
Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `<base>/<prefix>-*` prefix.
```

Every entry needs it, and the wording is not optional. [`resolve-technical-debt.md`](../resolve-technical-debt.md) routes an item to a hygiene playbook **only** when the entry names the playbook like this — an item that merely describes a flat prefix cluster gets hand-planned instead, which is not what you want here. The same sentence also tells a human reader that the work is a scripted, mechanical move rather than a judgment call they have to design.

Read `ai/shared/specs.md` in full and follow the “Complexity scale” and “Risk scale” sections at this point.

This example belongs in `## development`:

```
* Move the four flat `src/remote/widget-*.ts` files into `src/remote/widget/`.
Complexity: 3/10, Risk: 2/10
`widget-loop.ts`, `widget-manager.ts`, `widget-runner.ts`, and `widget-tools.ts` sit in `src/remote/` with four colocated tests and no bare `src/remote/widget.ts` entry. `src/remote/widget/` does not exist yet. Eleven other files across `src/` and `web/src/` need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/widget-*` prefix.
The four files are one concern, the widget session lifecycle, and carry their grouping in a filename prefix instead of a directory, so every new file in the area has to remember the convention to stay with its siblings.
No config file names any of the four paths literally, and a missed import is a compile error, so the exposure is a path built from a string at runtime.
```

If a build script instead named `src/remote/widget-loop.ts` literally, put the entry in `## deferred` and explain in the change risks paragraph that the script would fail to find the file after the move. Name the script and the path it needs to support before the move.

---

## Step 5 — Append entries to the backlog

Open `product/backlog/technical-debt.md`. Append each new entry to the end of its assigned section. Preserve all existing text and ordering.

Before moving on, verify:

1. `git status` shows `product/backlog/technical-debt.md` as the **only** changed file. No file under `src/` may appear. If one does, you moved something, which this task never does — revert it.
2. `git diff` shows only additions at the ends of `## development` or `## deferred`.
3. Every new entry is a complete Change Item, with both scores and all three paragraphs, spaced as the guideline's “Common rules” section says.
4. Every new entry names its target directory and ends its change plan with the trigger sentence in the exact form given in Step 4.
5. Each eligible blocked group appears once in `## deferred` with its blockers explained. Each eligible unblocked group appears once in `## development`. Neither section has a new entry for a group skipped as too small. No entry duplicates an item from Step 1.

If anything else changed on disk, revert it (`git checkout -- <file>`) before committing.

---

## Step 6 — Commit and push

Execute [`quick-commit.md`](../workspace/quick-commit.md) in full to commit the result on `master` and push it to the remote. Use a `chore` type subject, e.g.:

```
chore(backlog): log namespacing opportunities
```

(The workspace was checked out on `master` in Step 0, so the quick-commit push lands the change directly on `master` remote — no separate merge step is needed.)

---

## Step 7 — Report

Give the user a short report in this exact shape:

```
Prefix clusters seen:  <count from Step 2>
Skipped:               <count> (<base>/<prefix>: <one-line reason>, …)
New entries added:     <total> (product/backlog/technical-debt.md, ## development: <count>, ## deferred: <count>)
Entries:               <one line per new entry: section, qualified prefix, target dir, file counts, complexity, risk, blockers if deferred — or "none found">
Commit:                <short-sha> pushed to master | push failed (see above) | none (no changes)
```

Keep it brief. Done.
