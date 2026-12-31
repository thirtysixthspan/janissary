# Prepare Workspace

## Step 1 — Pull latest changes

1. Run `git checkout master` to switch to the primary branch.
2. Run `git pull origin master` to fetch the latest commits.

### What a workspace clone holds

A workspace clone that Janissary makes for a shell, a harness, or an agent run holds only the primary branch, so that it starts quickly. It is also shallow. A shell's clone has the newest commit (depth 1). A harness's or an agent run's has the newest 10 commits (depth 10). Other branches and older history stay on `origin` until you fetch them.

**To work on another branch,** fetch it by name and check it out:

```bash
git fetch origin <branch>
git checkout <branch>
```

For a pull request, `gh pr checkout <number>` does both. To see which branches exist, run `git ls-remote --heads origin`. A missing `origin/<branch>` means only that you haven't fetched it, not that the branch doesn't exist.

**Name the branch in every fetch and pull,** as in `git pull --rebase origin <branch>`. A `git fetch` or `git pull` that names no branch downloads every branch with its history, which undoes the quick start.

**To read older history,** run `git rev-parse --is-shallow-repository`. When it prints `true`, run `git fetch --unshallow origin master`. Do this before `git log`, `git blame`, or `git bisect` has to reach past the cut-off. Do it too before you compare another branch with `master`, as `git merge-base` and `git diff origin/master...HEAD` do, because the commit where the branch started may be past the cut-off.

---

## Step 2 — Install dependencies

**Audit the lockfile before installing.** Exit `0` permits installation of the locked dependency tree, including versions reported as quarantined; the audit reports those versions but only fails for an exact known-malicious release (`2`). Exit `1` means the check failed and is never permission to proceed. Exit `3` applies when checking a proposed package update, not when auditing an existing lockfile: do not update a quarantined package, and report the refused update. [`ai/guidelines/package.md`](../../guidelines/package.md) carries the full policy.

In a Janissary checkout — recognized by `bin/janus.mjs` at its root, and carrying the gate, the blocklist, and the lockfile itself — run it from the project directory:

```bash
./scripts/run.mjs check-malicious-package --audit ./package-lock.json
```

A project with no runner of its own reaches for the installation's instead, and then names this project's lockfile explicitly, because the gate reads the file it is given rather than the one beside the script:

```bash
$janissary/scripts/run.mjs check-malicious-package --audit <path to this project's lockfile>
```

A project that ships no gate of its own and is not a Janissary checkout has none to run; say so in the report and continue. Do not install a package to obtain one.

Then run `npm install --ignore-scripts` to ensure dependencies are up to date before doing anything else. This links every `node_modules/.bin` binary (vitest, tsc, eslint, …) but skips all lifecycle scripts — including the project's own `postinstall`, which runs `npx playwright install chromium`. Never let that run in a workspace: it downloads a ~130MB browser per workspace, and the sandbox denies writes to playwright's browser cache anyway.

---

## Step 3 — Run the dependency install scripts that matter

`--ignore-scripts` above also skipped the install scripts of the three packages that genuinely need them. Run them now:

```bash
npm rebuild esbuild node-pty unrs-resolver
chmod +x node_modules/node-pty/prebuilds/*/spawn-helper 2>/dev/null || true
```

This builds esbuild's platform binary, node-pty's native addon, and unrs-resolver's bindings — everything a full install provides except the playwright browser download.

---
