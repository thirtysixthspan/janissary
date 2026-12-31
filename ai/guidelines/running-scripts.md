# Running scripts

Use `$janissary/scripts/run.mjs <name>` to run any script in `scripts/`. Use `npm run <name>` for package scripts declared in `package.json`. Do not invoke a file under `scripts/` directly with `bash` or `node`; the runner resolves the script and keeps agent permissions scoped.

```bash
$janissary/scripts/run.mjs pr-check-changes     # runs scripts/pr-check-changes.sh
$janissary/scripts/run.mjs check-diff           # runs scripts/check-diff.mjs
$janissary/scripts/run.mjs                      # lists all available scripts
```

The scripts load from the installation but act on your working directory. So `check-diff`, git, gh, npm and the linters all run against the project you have open. That works in any project, not only a Janissary checkout.

The one exception is testing a change to a script itself. `$janissary/scripts/` is the installed copy, which may not be your working tree. A Janissary workspace, for example, points `$janissary` at the main checkout. When you edit a file under `scripts/`, run your edited copy with `./scripts/run.mjs <name>`. For example, after editing the diff checker, run `./scripts/run.mjs check-diff`.

All scripts in `scripts/` are considered trusted. Do not invoke them directly with `bash scripts/<name>.sh` or `node scripts/<name>.mjs`.

A [task module](task-modules.md) can hold its own script, which you run by the exact command its task gives and never through `$janissary/scripts/run.mjs`. See [Running a module's script](task-modules.md#running-a-modules-script) for the rest of the rules.
