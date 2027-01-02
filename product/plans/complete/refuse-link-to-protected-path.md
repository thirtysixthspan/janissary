# Refuse a link that resolves to a protected path inside the root
**Complexity: 1/10** — test-only change with 0 production lines or files, 2 requirements and 2 scenarios (p=2.76)

### Goal

Pin, with an authorization test, the existing refusal of an in-root link whose canonical target is a protected path. The production check already refuses such a link, but no test reaches it through a link: dropping the canonical protected-path check in `authorizeFileTarget` would pass every current case while letting a link to `.git/config` or a `.janissary` file be authorized as an ordinary target.

### Requirements

1. A link inside the root that resolves to `.git/config` inside the same root is refused by `authorizeFileTarget` with `{ ok: false, reason: 'Protected file' }`, matching the recorded entry's expected refusal.
2. A link inside the root that resolves to a file inside `.janissary` inside the same root is refused the same way, so neither protected segment reaches authorization through a link; each segment is a distinct member of the protected set, so each case can fail independently.
3. Neither refusal reads the protected file's body.

### Design decisions

- Add the cases to the existing `authorizeFileTarget` suite in `src/mcp/file/target.test.ts`, beside the direct protected-path and outside-root-link cases, using the suite's existing temp-root, `symlinkSync`, and read-tracking setup rather than any new helper or mock of the code under test.
- Make the change test-only: the production code at `src/mcp/file/target.ts:95` already computes the canonical refusal, so no production file changes.
- Parameterize the two protected targets (`.git/config` and a file under `.janissary`) in one test so the setup is written once and each protected segment is pinned.

### Preserved behavior

1. A directly requested protected path is still refused with `Protected file` and no body read; the regression guarded against is the lexical refusal weakening. Pinned by the existing test `refuses a protected path`.
2. An in-root link to an ordinary in-root file is still authorized to its canonical target; the regression guarded against is links being refused wholesale instead of by where they resolve. Pinned by the existing test `authorizes an in-root link to its canonical target`.
3. A link resolving outside the root is still refused as `Outside the workspace`; the regression guarded against is an outside target slipping through the new protected cases' setup. Pinned by the existing test `refuses a link that resolves outside the root`.

### Assumptions

1. The canonical protected check is the second operand at `src/mcp/file/target.ts:95`, `checkProtectedPath(path.relative(realRoot, realTarget))`, and it is the only protected-segment check on the canonical path because `checkRealTarget` at `src/file/read/policy.ts:84` checks containment and secret paths but no protected segments.
2. A directly requested protected path is already refused lexically at `src/mcp/file/target.ts:91`, so only a link whose own spelling is ordinary can isolate the canonical check at line 95; the new test must therefore request an ordinary link name such as `link.md`.
3. The governing spec already states the behavior, at `product/specs/mcp-server.md:99`: containment, secret, and protected-path rules apply to the location the tools actually inspect, including through a symlink inside the root. No spec text changes.

### Existing functionality

1. `tempRoot`, `symlinkSync`, and the `reads` tracker in `src/mcp/file/target.test.ts:35` build the temp workspace, link, and no-body-read assertion already used by the neighboring link cases; reuse them unchanged.
2. `authorizeFileTarget` at `src/mcp/file/target.ts:80` and its `FileTargetAuthorization` result are the unit under test; call them directly as the neighboring cases do.

### Implementation steps

1. Add the two protected-link cases to the `authorizeFileTarget` suite in `src/mcp/file/target.test.ts`: create the protected file inside the temp root, link an ordinary name to it, expect the `Protected file` refusal, and expect no reads. Then run `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `product/backlog/pull-request.md`, restoring the comment-and-heading skeleton when it empties, and move this plan to `product/plans/complete/`. No spec or help change is needed: the spec at `product/specs/mcp-server.md:99` already states the behavior and no command, flag, or key binding changes.

### Tests

- `src/mcp/file/target.test.ts`, `authorizeFileTarget` suite, new case `refuses a link that resolves to a protected path inside the root`: covers Requirements 1–3 for `.git/config` and a `.janissary` file. It rejects a wrong implementation that drops the canonical `checkProtectedPath` operand, because the ordinary link spelling passes the lexical check and only that operand refuses the resolved protected path.

### Out of scope

- Any production change to `authorizeFileTarget`, `checkRealTarget`, or `checkProtectedPath`; the recorded entry is a missing test, not a wrong refusal.
- Directory-link and missing-target variants of the same path; the file-link case pins the canonical protected check, and the missing/ordinary link behaviors are already covered by neighboring cases.
- User or developer documentation.

### Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm it passes, including the two new cases and every preserved-behavior test named above.
- Fault-detection check: temporarily drop the canonical `checkProtectedPath` operand in `authorizeFileTarget`, rerun `$janissary/scripts/run.mjs check-diff`, and confirm the new cases fail while the direct protected-path case still passes; then restore the operand and confirm green again. The visible failure is the new test expecting `{ ok: false, reason: 'Protected file' }` for the link.
