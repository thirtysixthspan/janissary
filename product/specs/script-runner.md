# Script runner

`scripts/run.mjs <name> [args...]` runs a maintenance script from `scripts/`, passing the remaining arguments through. Agents reach it as `$janissary/scripts/run.mjs`, so the scripts load from the installation but act on the working directory (see [[task-picker]]).

### Resolving a name

The runner tries `<name>.mjs`, then `<name>.sh`, then `<name>` exactly, and runs the first that exists. A `.sh` file runs under `bash`; anything else runs under `node`. The runner exits with the script's exit status. When nothing matches, it prints `run: script not found: <name>` to stderr and exits 1.

### Listing scripts

Run with no name, the runner prints `Available scripts:` and then one two-space-indented name per line, sorted alphabetically and without the `.mjs` or `.sh` extension. `runnableScriptNames` in `scripts/script-listing.mjs` decides what appears.

The listing shows only regular files ending in `.mjs` or `.sh`. It leaves out directories such as `e2e/`, Vitest suites named `*.test.mjs`, and `run.mjs` itself, because none of them can be run through the runner. Each name appears once, so a `release/` directory beside `release.mjs` gives a single `release` line, and a `.mjs` and `.sh` with the same base name give one line too.

Helper modules that other scripts import, such as `script-path.mjs`, are ordinary `.mjs` files and still appear in the listing.

### Quiet flags on runner scripts

The runner passes arguments through unchanged, so scripts can offer a quiet mode without a second entry point. `$janissary/scripts/run.mjs pr-check-gate --quiet` prints one status line per check and reports the retained log path on failure instead of the detailed step lines. `$janissary/scripts/run.mjs pr-rebase origin <branch> --quiet --check-diff` forwards the flag to the gate the rebase selects; the flag is never read as the remote or branch name. A quiet diff comes from the npm alias, called as `npm --silent run check:diff -- --quiet`, which keeps npm's launch banner out of the response.

A failed quiet check leaves its full output in a retained log. The failure step searches that path with `rg -n` or reads the original log instead of quoting a tool excerpt, and a red gate still stops the workflow. Name resolution, the script listing, and exit-status passthrough behave the same in quiet mode; detailed commands keep their full output for people and CI.

### Listing a file's authors

`file-authors <path>` prints one line per author of a file, with the author's commit count, name, and latest commit date, and puts the author with the most commits first. `--since <date>` counts only commits made after that date. A call without exactly one path prints `Usage: file-authors [--since <date>] <path>` to stderr and exits 1.
