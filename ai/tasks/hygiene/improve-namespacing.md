# Improve Code Namespacing (one directory namespace per run)

Make **one** safe, mechanical change. Move a cohesive group of sibling files, directories or both that share a naming prefix into a new or existing namespace. Drop the prefix from each moved item's name, update imports and verify the result.

For example, the flat files `src/acp-loop.ts`, `src/acp-manager.ts`, `src/acp-runner.ts`, `src/acp-tools.ts` all share the `acp-` prefix and belong together. They can move into `src/acp/` as `loop.ts`, `manager.ts`, `runner.ts`, `tools.ts` — the directory now carries the namespace, so the prefix is dropped from each filename. The same opportunity exists in `web/src/` and at any depth under either source tree: `src/remote/channel-capture.ts` → `src/remote/channel/capture.ts`, or `web/src/editor/search-panel.tsx` → `web/src/editor/search/panel.tsx`.

For example, `src/widget-panel/`, `src/widget-tools/` and `src/widget-runner.ts` can move together to `src/widget/panel/`, `src/widget/tools/` and `src/widget/runner.ts`. The file `src/widget-panel/widget-view.ts` becomes `src/widget/panel/widget-view.ts`. Strip the prefix only from the selected sibling's name.

**`<base>` is the selected parent directory**, such as `src`, `web/src`, `src/remote` or `web/src/editor`. Identify a group by **both `<base>` and `<prefix>`**. Select only immediate siblings of that parent. Keep each directory's entire subtree together, including tests and assets. Preserve extensions and keep each item in its original source tree. For web groups, follow [React code organization](../../guidelines/react-code-organization.md) and preserve feature boundaries.

**A file's colocated test moves with it — always.** Every existing `<base>/<prefix>-name.test.ts` or `.test.tsx` moves into the namespace beside its source as `<base>/<prefix>/name.test.ts` or `.test.tsx`. Tests are part of the group, not a separate concern: `src/acp-loop.test.ts` → `src/acp/loop.test.ts`.

Read `ai/shared/agents.md` in full and follow the “No AI attribution” section at this point.

This is a **pure move-and-rewire refactor**: relocate whole files and directories and fix the import paths that point at or out of them. Never change what any file *does* — no logic edits, no signature changes, no reformatting of code that only moved. The **only** edits you make inside any file are to the **strings in its import/export statements**. If you find yourself changing anything else, stop.

Moving files rewires real code, so the rule is simple: **the tests must pass before you start and still pass after. If you cannot keep them passing, put the files back the way they were** (the exact undo command is in Step 5).

Do the steps below **in order**. Do not skip steps. Do not invent your own process. This task is deliberately mechanical — follow the rules literally rather than trying to be clever, and lean on the compiler (Step 6) to catch every mistake for you.

Read `ai/shared/agents.md` in full and follow the “Run autonomously” section at this point. Only stop early if the project isn't green before you start (Step 1), or if every remaining candidate group is blocked (see "Blocked work" below).

## The work item: named, handed over, or your own pick

1. **Named by the user at invocation** — e.g. `execute ai/tasks/hygiene/improve-namespacing.md "src/remote/channel-*"`. Accept a bare prefix, a glob, a source file (`src/remote/channel-capture.ts`), a prefixed directory (`src/remote/channel-tools/`), a target directory (`src/remote/channel/`) or a paraphrase such as "the monitor files". Resolve exactly one parent and prefix under `src/` or `web/src/`. For a directory path, check whether it names a sibling to move or a namespace to receive siblings. For a bare prefix, survey both trees recursively. Use the supplied context to resolve multiple matches. If ambiguity remains, report the matching groups and stop. If no group matches, report that and stop.

1. **Named by the user at invocation** — e.g. `execute ai/tasks/hygiene/improve-namespacing.md "<prefix>"`. The argument may be a bare prefix (`widget`), a glob (`src/remote/channel-*` or `web/src/editor/search-*`), a source file (`src/remote/channel-capture.ts`), a prefixed directory (`src/remote/channel-tools/`), a target directory (`src/remote/channel/`), or a paraphrase such as "the monitor files". Resolve it to exactly one parent-and-prefix group under `src/` or `web/src/`. A source path fixes the parent directory. For a directory path, check both the named sibling and the possible namespace it would receive. for a bare prefix, survey both trees recursively. If several parents match, use the supplied context to resolve one; if it remains ambiguous, report the matching groups and stop. If no matching siblings exist, report that no matching group was found and stop. Do not fall back to picking your own.
2. **Handed over with a backlog item** — [`resolve-technical-debt.md`](../resolve-technical-debt.md) runs this task against the prefix a `./product/backlog/technical-debt.md` entry names (its Step 2A). Entries written by [`find-namespaces.md`](../research/find-namespaces.md) name that prefix explicitly; treat it exactly like a user-named one.
3. **Neither** — you choose the group yourself, from the cluster survey in Step 2 and the ranking in Step 3, as written.

A named or handed-over group replaces **only** the selection in Step 3. Everything else runs unchanged: Step 1's baseline gates, Step 3's file listing (you still enumerate the group's exact files and directories and its bare entry), the **Blocked work** rules below, the Step 5 recipe, and the Step 6 compiler loop. If the named group is blocked by one of those rules — a name collision, a needed logic edit, a config file hard-coding a path — say which rule blocked it and stop; never silently substitute a different group. The three-item minimum rule does not block a named group: when the request names it, move it however small it is.

## What you may and may not do

### Safe work — DO IT AUTOMATICALLY, never ask

When your plan is **only** safe work, you **must carry it out yourself, start to finish, without stopping.** Do **not** ask "Do you want me to proceed?". Do **not** pause to show the plan for approval. Do **not** wait for confirmation. Just make the change and verify it.

Move the selected siblings and any related bare entry by the recipe in Step 5. Keep existing namespace contents in place. Update only import paths in moved files and their callers. A selected directory moves as a unit, including every tracked descendant.

### Blocked work — skip and pick a different group

If doing the move would require any of the following, **go back to Step 3** and pick the next-best group instead. Never ask the user — just skip and move on.

1. Changing any file's **behavior, logic, exports' shapes, or call signatures** — a namespace move only relocates files and rewrites import *paths*. If a group can't be moved without a logic edit, it's blocked.
2. A **new** group with fewer than **3** related items. Count each prefixed source file and each prefixed directory containing at least one source file once. Tests and bare entries add nothing to the count. This minimum applies only to your own pick when the namespace does not yet exist.
3. A **name collision**. Compare every destination against the other moves and the existing namespace, including tests and the bare entry. A directory must have a free destination. For example, `widget-panel/` cannot move to `widget/panel/` if that directory already exists, even when its files have different names. Never merge directories or let `git mv` nest one inside another.
4. A hard-coded path in configuration, a build script or other code that would need an edit beyond an import path. Check paths to directories and descendants as well as individual files.

If every remaining candidate group is blocked, report which groups you considered and why each was blocked, and stop without moving any files.

> **The only files you may touch:** (a) the files in the one group you picked — you *move* them; and (b) any file, anywhere in `src/` or `web/src/`, that imports a moved file — you edit **only the import path string** in it. You may **not** edit any file's logic, move code *within* a file, change any test's assertions, or reformat anything.

---

## Step 0 — Prepare the workspace

Execute `ai/tasks/workspace/prepare-workspace.md` in full before doing anything else.

---

## Step 1 — See the starting state (run these, write the numbers down)

Run all four and read the output:

```bash
npm run typecheck 2>&1
npm run lint 2>&1
npm run test 2>&1
npm run quality 2>&1
```

Then record these starting numbers — you will compare against them at the end. Put them straight into your report draft (Step 7):

- **TypeScript:** `npm run typecheck` must finish with **no errors**. If it errors before you touch anything, STOP and tell the user — do not start a move on a project that doesn't compile.
- **Lint:** near the end of `npm run lint` there is a summary line like `✖ 16 problems (0 errors, 16 warnings)`. Write down the **errors** and **warnings** counts. A namespace move should leave both **unchanged**.
- **Tests:** they must be **green** (all passing). If any test is already failing **before** you touch anything, STOP and tell the user.
- **Quality (FTA):** `npm run quality` prints a table per area. A namespace move does not change any file's score or line count — treat this as a **must-not-regress** check, not a target to improve.

Always run these fresh. Do not trust earlier output in the conversation. If any of the three gates (TypeScript clean, tests green) is not met, stop now.

---

## Step 2 — Find the prefix clusters

Survey both trees recursively. For each non-test TypeScript source, count its own prefixed filename and each prefixed ancestor directory once per path. This gives each directory one vote regardless of how many sources it holds. List existing directories separately to identify targets.

```bash
rg --files src web/src -g '*.ts' -g '*.tsx' | awk '
  /\.test\.tsx?$/ { next }
  {
    item = $0
    while (item != "src" && item != "web/src") {
      parent = item; sub(/\/[^\/]+$/, "", parent)
      name = item; sub(/^.*\//, "", name)
      if (name ~ /^[^-]+-.+/ && !seen[item]++) {
        sub(/-.*/, "", name)
        print parent "/" name
      }
      item = parent
    }
  }
' | sort | uniq -c | sort -rn
find src web/src -type d -print | sort
```

Each row gives the combined count and target directory. For example, `src/remote/channel` counts `channel-*.ts(x)` files and `channel-*/` directories directly under `src/remote/`. A nested prefix belongs to its own parent. Named or handed-over groups remain eligible regardless of size.

---

## Step 3 — Pick exactly one group to namespace

**A named or handed-over group skips sub-steps 1–4 below** — it is already chosen. Check it against **Blocked work**, then continue at "Now list the **exact siblings**" further down this step, which you still do in full.

1. List every group with **3 or more items** and every smaller group whose target directory already exists.
2. Read the candidate files and directory contents together. Check the existing namespace when present. Keep only siblings that belong to the same concern. Exclude unrelated siblings and their tests. If only part of a directory belongs, leave the whole directory in place.
3. Recount after exclusions. Cross out blocked groups, groups already fully namespaced and groups that share a prefix by coincidence.
4. Prefer a clearly related group for an existing namespace or a new group of **3 to 6 items**. Pick a larger group only if no moderate group qualifies. Choose the most cohesive group.

State the parent, prefix and counts of directories, source files and tests. Include descendants in the file counts.

Now list the **exact siblings** for any group, including a named one:

```bash
find <base> -maxdepth 1 \( -type d -name '<prefix>-*' -o -type f \( -name '<prefix>-*.ts' -o -name '<prefix>-*.tsx' \) \) -print | sort
```

For each selected directory, list its tracked contents recursively with `git ls-files -- <base>/<prefix>-name/`. Check `git status --short --ignored -- <directory>` for local files. If the move would carry unrelated local files, treat the directory as blocked. For each selected flat source, include every colocated test, checking both test extensions. Then check for a bare entry and its tests:

```bash
find <base> -maxdepth 1 -type f \( -name '<prefix>.ts' -o -name '<prefix>.tsx' -o -name '<prefix>.test.ts' -o -name '<prefix>.test.tsx' \) -print
```

If a related `<base>/<prefix>.ts` or `.tsx` exists, it is part of the move and becomes `<base>/<prefix>/index.ts` or `.tsx`, preserving the extension. Include any existing colocated bare-entry tests as `index.test.ts(x)` too. If neither exists, there is no bare entry — do **not** create one. We never invent a barrel `index.ts` where none existed; callers import files directly (see [`../../guidelines/imports-and-barrel-files.md`](../../guidelines/imports-and-barrel-files.md)).

---

## Step 4 — Write the move inventory (a note to yourself, then keep going)

Before touching anything, write down — for yourself, not as a message to send — the complete inventory. This is what keeps a large move from losing track:

**A. The move list.** Write `old → new` for each selected sibling and each descendant of a selected directory. Mark which entries need their own `git mv`:

```
<base>/<prefix>-loop.ts        → <base>/<prefix>/loop.ts
<base>/<prefix>-loop.test.ts   → <base>/<prefix>/loop.test.ts
<base>/<prefix>-manager.ts     → <base>/<prefix>/manager.ts
<base>/<prefix>-tools/         → <base>/<prefix>/tools/
<base>/<prefix>-tools/util.ts  → <base>/<prefix>/tools/util.ts  (moves with tools/)
<base>/<prefix>.ts             → <base>/<prefix>/index.ts     (only if a bare entry exists)
```

Drop **only** the leading `<prefix>-` from the selected sibling. Keep the rest (`harness-recording-file.ts` becomes `recording-file.ts`). Check every destination before moving anything, including the directory roots.

**B. The importer list.** Search both trees for references to the moved files and directories. Also read every moved file for outbound imports, including imports that never mention the prefix:

```bash
rg -n -F '<prefix>' src web/src
```

Read each hit. The ones that matter are **import/require/mock paths** — lines like `from '.../<prefix>-name.js'`, `import('.../<prefix>-name.js')`, or `vi.mock('.../<prefix>-name.js')`. (Hits that are string literals, comments, or command names — not module paths — do not move; leave them.) Resolve each path to its actual old target and match it against the move inventory. A matching prefix alone is insufficient: the same prefix can exist in another parent directory. Include references to the bare entry, exports, dynamic imports, requires, mocks, and configured aliases such as `@shared/`. Note which files contain such paths. Resolve directory imports to their actual entry files. Record the original importer and target for each path before moving either one.

Recheck the inventory against **Blocked work**. If a rule blocks a named or handed-over group, report the rule and paths and stop. For your own pick, return to Step 3 and choose the next eligible group. Otherwise proceed to Step 5.

---

## Step 5 — Make the change

Do the three sub-steps **in order**: move, then rewire, then let the compiler catch the rest.

### 5a — Move every file with `git mv`

Create the directory only when it does not already exist, then move each selected sibling on its own line. Existing namespace files stay where they are:

```bash
mkdir -p <base>/<prefix>
git mv <base>/<prefix>-loop.ts <base>/<prefix>/loop.ts
git mv <base>/<prefix>-loop.test.ts <base>/<prefix>/loop.test.ts
git mv <base>/<prefix>-manager.ts <base>/<prefix>/manager.ts
git mv <base>/<prefix>-manager.test.ts <base>/<prefix>/manager.test.ts
git mv <base>/<prefix>-tools <base>/<prefix>/tools
```

Move each directory once. Its descendants travel with it. Follow each flat source move with its existing test companions, preserving extensions. If a related bare entry exists, move it to `index.ts` or `index.tsx` and move its existing test companions to `index.test.ts(x)`.

Then sanity-check that the moves match your inventory exactly:

```bash
git status
```

You should see one rename per file in your list — **including every tracked descendant and every selected `.test.ts(x)` file** — and nothing else. Repeat the Step 3 listing and confirm no selected file or directory remains at its old path. Unrelated prefix matches that were excluded from the inventory stay in place. If any source or test file is missing from the renames, you skipped it — move it now.

### 5b — Rewire imports from the inventory

For each import, export, require or mock path, look up the **original** importer and target in the inventory. Use the new location for each that moved and its original location otherwise. Change only the path string.

- **Relative paths.** Start at the importer's new parent and follow the shortest relative path to the target. Add `./` for a sibling or descendant. If both files moved together inside one directory, the relative path stays the same.
- **Aliases.** Keep the alias base, such as `@shared/`. Update the part after it only when the target moved.
- **Packages and built-ins.** Leave specifiers such as `react` and `node:fs` alone.

For the example in Step 4, these paths illustrate the different cases:

| Original importer | Before | After |
| --- | --- | --- |
| `src/main.ts` | `./widget-tools/util.js` | `./widget/tools/util.js` |
| `src/widget-tools/util.ts` | `./helper.js` | `./helper.js` |
| `src/widget-tools/util.ts` | `../widget-loop.js` | `../loop.js` |
| `src/widget-loop.ts` | `./widget-tools/util.js` | `./tools/util.js` |
| `src/widget-tools/util.ts` | `../config.js` | `../../config.js` |
| `src/widget-loop.ts` | `./widget.js` | `./index.js` |

Preserve NodeNext extensions under `src/` (`.js` for `.ts`, `.jsx` for `.tsx`, `.json` for JSON). Keep extensionless web imports extensionless and retain stylesheet extensions. For example, a caller of `./search-panel` that resolves to `search-panel/index.tsx` now imports `./search/panel`. Check that each path still resolves to the intended file.

### If you need to undo

If the move gets tangled and you cannot get it clean, revert everything this task did and go back to Step 3 (or report that no safe namespace was available). This is the reliable undo — `git checkout .` does **not** undo a staged `git mv`, so use:

```bash
git reset --hard HEAD
git clean -fd src web
```

`reset --hard` restores every tracked file (returning the moved files to their old names) and `git clean -fd src web` deletes the now-empty new directory and any leftover new files. This discards all uncommitted work under `src`/`web`, which — after Step 0 — is only this task's own changes.

---

## Step 6 — Verify with the compiler-driven fix loop

This is where mistakes get caught and fixed. Run typecheck first; it pinpoints every broken path.

```bash
npm run typecheck 2>&1
```

**The fix loop:**

1. Read each error. Resolve the reported path against the original target in the inventory. Check the new importer depth and the new target path, including directory names. Fix only the path string.
2. Re-run `npm run typecheck 2>&1`.
3. Repeat until it reports **no errors**.

Guardrail against looping forever: the error count must **drop on every pass**. If you complete a pass and the count did not go down (you're guessing at the same path, or an error isn't a path problem), **stop guessing** — run the reliable undo in Step 5 and report what blocked you. Do not thrash.

Once TypeScript is clean, run the rest — in this order:

```bash
npm run test 2>&1
npm run lint 2>&1
npm run quality 2>&1
```

- **Tests pass.** Every test stays green. A failure is again a stale import/mock path (in a moved test or a file it imports) — fix the **path**, never a test's assertions. If it won't go green quickly, undo (Step 5) and report.
- **Lint is no worse.** The `✖ … problems (… errors, … warnings)` line must match Step 1 — **errors 0**, warnings the **same** count. A new finding is usually a dropped `.js` extension or an import left unused/misordered by a re-path — fix it in the source. Never silence with `eslint-disable`.
- **Quality did not regress.** FTA scores and line counts should be **unchanged** (files only moved). If a score changed, you edited more than a path — find and revert that stray edit.

Finally, confirm no old path survives. For **each** old filename stem and directory name in your move list, grep and inspect:

```bash
rg -n '<prefix>-loop' src web/src -g '*.ts' -g '*.tsx'
```

Repeat for each old name, including `<prefix>-manager`, `<prefix>-tools` and any moved bare entry. Resolve each hit against the inventory. If an import, export, require or mock still points at an old path, apply Step 5b and rerun typecheck. Leave unrelated matches alone.

---

## Step 7 — Report

Give the user a short report in this exact shape:

```
Namespace:        <base>/<prefix>/   (from <base>/<prefix>-*)
Directories:      <n> (old -> new, one per line, or none)
Files moved:      <n> source + <n> test + <n> other (include descendants)
Bare entry:       <base>/<prefix>.ts(x) -> <base>/<prefix>/index.ts(x)   (or: none; list tests too)
Imports rewired:  <n> inbound files, <n> moved files re-pathed
Typecheck loop:   clean after <n> pass(es)
Tests:            all pass / <what failed>
Lint problems:    <before> -> <after>   (must be unchanged)
Quality (FTA):    unchanged / <what moved>
```

Keep it brief. Done.
