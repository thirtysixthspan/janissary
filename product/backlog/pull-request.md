<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove the duplicated workspace output-path validation shared by the build and comparison scripts.

Existing Issue: `demo/yusuf/source/build.py` and `demo/yusuf/source/compare.py` each implement their own `parse_args` and `resolve_output` copies of the workspace-root containment check and the `demo/yusuf/` refusal even though `compare.py` already imports `build`, so the same safety rule lives in two places that already differ in defaults, messages, and `--plain` handling. Severity: 2/10

Existing Risk: 3/10 - A future change to the containment rule or protected path applied to only one copy lets the other script write where the rule forbids, and no automated test would catch the drift.

Proposal Risk: 1/10 - A single shared validation helper keeps both scripts on one rule, though the guard remains covered only by manual refusal checks until a test is added.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "deduplicate the demo source scripts' workspace path validation". Extract the shared workspace-root resolution and containment/refusal logic used by `demo/yusuf/source/build.py` and `demo/yusuf/source/compare.py` into one helper (for example in `demo/yusuf/source/build.py`, which `compare.py` already imports) parameterized by whether destinations inside `demo/yusuf/` are refused and by the error message prefix, leaving each script's CLI options and defaults (`demo/yusuf/yusuf.glb`, `temp/yusuf-plain.glb`, and `temp/yusuf-study`) unchanged. Keep `--output` and `--output-dir` accepting relative, absolute, and `..`-containing paths that resolve inside the workspace while both continue to reject escapes outside the workspace and, for `--plain` and the comparison script, destinations inside `demo/yusuf/`; no automated test covers either refusal path today, so verify the refactor by exercising each script's refusal cases (inside the workspace, outside the workspace, and inside `demo/yusuf/`) and keep the committed GLB and `scripts/demo-yusuf.test.mjs` untouched.
