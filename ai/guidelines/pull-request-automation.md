# PR automation

Follow the [merge-to-master playbook](../tasks/workspace/merge-change-to-master.md) for the complete workspaced workflow, including its final report. Run the `scripts/pr-*.sh` helpers through `$janissary/scripts/run.mjs <name>`. They can also be run separately for manual steps. The workflow creates one commit with a single author, forbids `Co-Authored-By:` trailers and AI attribution, and uses [Conventional Commits](conventional-commits.md) for the commit and PR title.

| Runner arguments | Behavior |
| --- | --- |
| `pr-check-changes` | Lists uncommitted changes and commits ahead of `master`. Returns nonzero if there is nothing to ship. |
| `pr-check-gate [--quiet]` | Runs typecheck, lint, and tests. A hard failure, including CSS errors reported by those checks, blocks progress. Lint warnings alone allow it to pass. The human quality gate (`npm run check:full`) includes the additional complexity, duplication, and dead-code checks. |
| `pr-create-branch <branch>` | Creates and switches to the named branch. No-op if already on it. |
| `pr-commit "<subject>" ["<body>"]` | Stages all changes and commits with the configured author. The helper adds no co-author trailer. |
| `pr-resolve-remote` | Reads `origin` and prints `OWNER_REPO BRANCH GH_URL`. Carry those values into subsequent calls. |
| `pr-push-branch [remote] [branch]` | Pushes to GitHub with upstream tracking. |
| `pr-create-pr <owner/repo> <branch> "<title>" [body-file]` | Opens against `master` and prints the PR URL. When supplying a body, pass the file path. |
| `pr-check-mergeable <branch> <owner/repo>` | Polls up to six times at two-second intervals. `MERGEABLE` permits progressing to the workflow's next gate. On `CONFLICTING`, resolve via the playbook. `UNKNOWN` leaves mergeability unresolved. |
| `pr-rebase <remote> [branch] [--check-diff] [--quiet]` | Fetches `master`, rebases, runs the selected gate, and force-pushes with lease when clean. Exit `0` means done. On `2`, resolve the listed conflicts and rerun the same command. Exit `1` means a hard error. |
| `pr-wait-checks <branch> <owner/repo>` | Runs `gh pr checks --watch` until the checks finish. Returns nonzero on failure. A PR with no configured checks counts as passed. |
| `pr-merge <branch> <owner/repo>` | Squash-merges and deletes the remote branch. |

For a standalone merge, require `MERGEABLE` and passing PR checks. For the workspaced merge-to-master playbook, use its explicit exception. Run `--check-diff` on rebase and merge once GitHub reports `MERGEABLE` without waiting on PR checks. Stop and report a failed required gate or other hard error. Leave an open PR unmerged while conflicts or required checks remain unresolved.

The helpers work from normal checkouts and independent workspace clones, where `origin` already points to the root repo's GitHub remote over HTTPS. In a sandboxed workspace, `gh` uses the scoped personal access token injected into `GH_TOKEN` from `.janissary/github-token`. The local Git `credential.helper` (`!gh auth git-credential`) uses that same token for `git push`. Without it, sandboxed GitHub operations fail and SSH credentials are unavailable. Outside the sandbox, normal credentials apply. See [GitHub push/PR access](../../documentation/developer-documentation/workspace-sandbox.md#github-pushpr-access).

The playbook supplies arguments and a PR body file for non-interactive operation. If `gh` is missing from `PATH`, the scripts that use it try `/usr/local/opt/gh/bin/gh`. Use `which gh` and `gh auth status` to diagnose setup.
