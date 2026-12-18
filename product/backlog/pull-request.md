<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the demo GLB test's accessor byte-size arithmetic so every glTF component type is measured accurately.

Existing Issue: `validateGlb` in `scripts/demo-yusuf.test.mjs` hard-codes only componentType 5126 as 4 bytes and 5123 as 2 bytes and defaults every other componentType, including glTF SHORT 5122 and UNSIGNED_INT 5125, to 1 byte, so its accessor-versus-bufferView bounds check undercounts element sizes, misses unknown component types, and never checks a bufferView's referenced buffer or that the view fits the buffer's declared byteLength. Severity: 2/10

Existing Risk: 3/10 - A later export using UNSIGNED_INT indices or SHORT attributes can carry an out-of-bounds accessor past the only structural guard and leave the test passing on a malformed deliverable.

Proposal Risk: 1/10 - With the full glTF component-size table, buffer checks, and malformed-accessor fixtures the validator measures real byte ranges, though its remaining coverage is only as broad as the fixtures added.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "correct the demo GLB test's accessor validation and byte sizes". In `scripts/demo-yusuf.test.mjs`, replace the ternary element-size lookup in `validateGlb` with an explicit componentType byte-size table covering signed and unsigned byte, signed and unsigned short, unsigned int, and float types (5120 and 5121 -> 1, 5122 and 5123 -> 2, 5125 and 5126 -> 4), throw on an unknown componentType, and require `accessor.count` to be a non-negative safe integer so the computed range cannot collapse to NaN. Also validate each buffer view's `buffer` index references a declared entry in `json.buffers` and that its `byteOffset + byteLength` fits both that buffer's `byteLength` and the BIN payload. Add focused tests that build minimal valid GLBs in scratch files with an UNSIGNED_INT accessor, and separately a SHORT accessor, whose computed range exceeds its bufferView, asserting `validateGlb` rejects each while the committed model's existing size, header, embedded-resource, and malformed-BIN assertions keep passing unchanged.


* Remove the duplicated workspace output-path validation shared by the build and comparison scripts.

Existing Issue: `demo/yusuf/source/build.py` and `demo/yusuf/source/compare.py` each implement their own `parse_args` and `resolve_output` copies of the workspace-root containment check and the `demo/yusuf/` refusal even though `compare.py` already imports `build`, so the same safety rule lives in two places that already differ in defaults, messages, and `--plain` handling. Severity: 2/10

Existing Risk: 3/10 - A future change to the containment rule or protected path applied to only one copy lets the other script write where the rule forbids, and no automated test would catch the drift.

Proposal Risk: 1/10 - A single shared validation helper keeps both scripts on one rule, though the guard remains covered only by manual refusal checks until a test is added.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "deduplicate the demo source scripts' workspace path validation". Extract the shared workspace-root resolution and containment/refusal logic used by `demo/yusuf/source/build.py` and `demo/yusuf/source/compare.py` into one helper (for example in `demo/yusuf/source/build.py`, which `compare.py` already imports) parameterized by whether destinations inside `demo/yusuf/` are refused and by the error message prefix, leaving each script's CLI options and defaults (`demo/yusuf/yusuf.glb`, `temp/yusuf-plain.glb`, and `temp/yusuf-study`) unchanged. Keep `--output` and `--output-dir` accepting relative, absolute, and `..`-containing paths that resolve inside the workspace while both continue to reject escapes outside the workspace and, for `--plain` and the comparison script, destinations inside `demo/yusuf/`; no automated test covers either refusal path today, so verify the refactor by exercising each script's refusal cases (inside the workspace, outside the workspace, and inside `demo/yusuf/`) and keep the committed GLB and `scripts/demo-yusuf.test.mjs` untouched.
