<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the technical-debt gap of a talisman overlap wrapper with no colocated test pinning its runtime behavior through the ambient shim.

Existing Issue: agent-lint/src/talisman-overlap.ts and agent-lint/src/talisman-overlap-shim.d.ts ship with no caller and no colocated test, so the hand-written ambient declaration can pass strict typechecking while the real talisman/metrics/overlap.js subpath, its default export, or its empty-input semantics differ at runtime undetected. Severity: 4/10

Existing Risk: 4/10 - A future talisman bump or a wrong shim assumption breaks the sole overlap import site silently, because typechecking trusts the shim and no test imports talismanOverlap, surfacing only when a later caller reaches it.

Proposal Risk: 2/10 - A test through the real wrapper pins the pinned talisman behavior, but a future talisman release can still change its subpath or semantics, which the test would then report as a failure rather than prevent.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "add a colocated test pinning talismanOverlap runtime behavior through its ambient shim". Create agent-lint/src/talisman-overlap.test.ts following the colocated pattern in agent-lint/src/rules/duplicate-instruction.test.ts, importing talismanOverlap from './talisman-overlap.js' and asserting identical arrays return 1, disjoint arrays return 0, a partial-overlap case whose expected coefficient is taken from the installed talisman@1.1.6 source or documentation in agent-lint/node_modules after that task installs agent-lint dependencies, duplicated entries behaving as talisman's set semantics dictate, and empty input on either side matching talisman's actual result. If the empty case yields NaN, change only agent-lint/src/talisman-overlap.ts to return 0 when either argument is empty and document that precondition beside talismanOverlap; otherwise leave the pass-through wrapper unchanged and record the observed empty behavior in the test name or a comment. Touch no caller and no existing test; verify with npm --prefix agent-lint run test and npm --prefix agent-lint run typecheck in that later task.


* Correct the stale built-ins-only runtime claim left inaccurate by adding the talisman runtime dependency.

Existing Issue: agent-lint/README.md still states agent-lint uses only Node.js built-ins at runtime while agent-lint/package.json now declares talisman 1.1.6 as its first runtime dependency and agent-lint/src/talisman-overlap.ts imports talisman/metrics/overlap.js, so the stand-alone instructions describe a dependency-free runtime the manifest no longer matches. Severity: 2/10

Existing Risk: 3/10 - A stand-alone user or distributor trusting the built-ins-only claim can copy the built output without installing agent-lint dependencies and hit a missing talisman module once a caller imports the wrapper.

Proposal Risk: 1/10 - A README wording fix carries no behavior risk, but a timeless sentence naming talisman is needed so the correction does not itself go stale when the wrapper gains a caller.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2531 "correct agent-lint README built-ins-only runtime claim after adding talisman". In agent-lint/README.md replace the stand-alone built-ins-only sentence with wording that names talisman 1.1.6 in agent-lint/package.json as a runtime dependency installed by npm ci before build and run, and search agent-lint/README.md and product/specs/agent-lint.md for any other runtime built-ins-only claim, updating only exact matches found. Change no code, manifest, or lockfile, and verify with a grep for the old claim and the agent-lint test suite in that later task, since agent-lint's own rules lint Markdown in this tree.
