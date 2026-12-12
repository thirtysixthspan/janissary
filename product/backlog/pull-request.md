<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the technical-debt gap of a talisman overlap wrapper with no colocated test pinning its runtime behavior through the ambient shim.

Existing Issue: agent-lint/src/talisman-overlap.ts and agent-lint/src/talisman-overlap-shim.d.ts ship with no caller and no colocated test, so the hand-written ambient declaration can pass strict typechecking while the real talisman/metrics/overlap.js subpath, its default export, or its empty-input semantics differ at runtime undetected. Severity: 4/10

Existing Risk: 4/10 - A future talisman bump or a wrong shim assumption breaks the sole overlap import site silently, because typechecking trusts the shim and no test imports talismanOverlap, surfacing only when a later caller reaches it.

Proposal Risk: 2/10 - A test through the real wrapper pins the pinned talisman behavior, but a future talisman release can still change its subpath or semantics, which the test would then report as a failure rather than prevent.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "add a colocated test pinning talismanOverlap runtime behavior through its ambient shim". Create agent-lint/src/talisman-overlap.test.ts following the colocated pattern in agent-lint/src/rules/duplicate-instruction.test.ts, importing talismanOverlap from './talisman-overlap.js' and asserting identical arrays return 1, disjoint arrays return 0, a partial-overlap case whose expected coefficient is taken from the installed talisman@1.1.6 source or documentation in agent-lint/node_modules after that task installs agent-lint dependencies, duplicated entries behaving as talisman's set semantics dictate, and empty input on either side matching talisman's actual result. If the empty case yields NaN, change only agent-lint/src/talisman-overlap.ts to return 0 when either argument is empty and document that precondition beside talismanOverlap; otherwise leave the pass-through wrapper unchanged and record the observed empty behavior in the test name or a comment. Touch no caller and no existing test; verify with npm --prefix agent-lint run test and npm --prefix agent-lint run typecheck in that later task.

