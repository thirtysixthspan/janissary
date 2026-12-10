<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Deepen each harness child's shallow clone during setup, so a delegated review or update on a pull request branch longer than ten commits still finds its own plan and its merge base.

Existing Issue: The guideline's child setup checks out the named branch in a fresh clone that holds only the newest ten commits of each branch and never deepens it, while the review and update children it launches find the pull request's own plan from the first commit of `origin/master..HEAD` and diff against `origin/master...HEAD`, and both need the branch's history back to its merge base. Severity: 7/10

Existing Risk: 7/10 - A decomposed plan's branch passes ten commits quickly with its review, repair, and backlog commits, and then a full review child misses or misidentifies the own plan or fails on a missing merge base, and the Step 8 update child identifies the wrong plan, which build-a-complex-feature.md treats as a blocker, so every large feature stalls.

Proposal Risk: 2/10 - Unshallowing costs one extra fetch per child on a large repository, and the step only helps if the setup states it outright rather than leaving it to each child's judgment.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "deepen delegated child clones so plan discovery and merge-base diffs work on long PR branches". In ai/guidelines/harness-delegation.md, section "Tell the child how to set up", add a step after the branch checkout and SHA confirmation: when `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin` before the task's own steps. Give the reason in one sentence: review-pull-request.md Step 2 and update-pull-request.md Step 3 read the branch's first commit from `git log --reverse origin/master..HEAD`, and an aggregate review diffs `origin/master...HEAD`, which fails with no merge base in a depth-ten clone. In the same file, make the "Publish before the launch" paragraph, which states the ten-commit limit today, point at the new setup step. Leave ai/tasks/feature/build-a-complex-feature.md and ai/tasks/feature/build-a-feature.md deferring setup to the guideline rather than restating it. These are ai/ files, which get no automated tests under ai/guidelines/testing-practices.md, so verify by reading the guideline end to end. Optionally confirm by hand, in a depth-ten clone of a branch with more than ten commits, that `git diff origin/master...HEAD` fails before the fetch and succeeds after it.


* Close the containment gap where the shared child setup makes every delegated review install and rebuild the reviewed branch's dependencies, which the review task forbids.

Existing Issue: The guideline tells every harness child to execute prepare-workspace.md in full and rerun its install Steps 2 and 3 on the checked-out pull request branch before its task's own steps, while review-pull-request.md forbids running `npm install`, `npm rebuild`, or any part of prepare-workspace.md and treats the missing install as a security property, and build-a-complex-feature.md Step 6 and build-a-feature.md Step 8 both say to preserve that task's rules. Severity: 5/10

Existing Risk: 5/10 - Each review child gets contradictory instructions, so it either breaks its own task's forbidden rule and runs the native install builds of esbuild, node-pty, and unrs-resolver from the reviewed branch's lockfile, or it ignores its launch context, and an install that rewrites `package-lock.json` leaves a dirty tree that stops the review at its clean-tree check.

Proposal Risk: 2/10 - A review child needs only `git` and `gh`, so the remaining hazard is a future task that does need dependencies being exempted by mistake, which a reader of the guideline's rule would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "exempt review children from the guideline's dependency installation". In ai/guidelines/harness-delegation.md, section "Tell the child how to set up", add a rule that a child whose own task forbids installing dependencies, today ai/tasks/feature/review-pull-request.md Forbidden 8, runs only Step 1 of prepare-workspace.md (check out and pull `master`) and then the branch fetch, checkout, and SHA confirmation, and never Steps 2 and 3. Word it so the child task's no-install rule always wins over the setup, so the next such task is covered without a list to maintain. In ai/tasks/feature/build-a-complex-feature.md Step 6 items 1 and 4 and Step 9 item 1, and in ai/tasks/feature/build-a-feature.md Step 8 item 1, add one clause telling the orchestrator to give each review child that reduced setup in its `context`. Do not change review-pull-request.md. These ai/ files get no automated tests, so verify by reading the guideline and both playbooks and confirming that no review launch still reaches `npm install` or `npm rebuild`.


* Check that `JANISSARY_HARNESS` is set in the same up-front gate as the harness tool, so a caller that can't name its own harness stops before it prepares, seeds, pushes a branch, or opens a pull request.

Existing Issue: The guideline's stop for an unset `JANISSARY_HARNESS` sits in its launch rules, so build-a-complex-feature.md reaches it only at its first launch, after Step 0 has prepared the workspace, run the feature-map seeder, and pushed an empty feature branch, and build-a-feature.md reaches it only in Step 8, after implementing and opening the pull request, although both playbooks already run an up-front gate for the harness tool. Severity: 4/10

Existing Risk: 3/10 - A harness on a far host running an older Janissary, or a session started outside a harness tab, does a whole setup or implementation pass and then stops, leaving a stray pushed feature branch or an open, unreviewed pull request for a human to clean up.

Proposal Risk: 1/10 - The check moves earlier without changing what it checks, so the only remaining failure is a caller whose variable is set but wrong, which nothing here can detect.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "check JANISSARY_HARNESS in the up-front harness gate". In ai/guidelines/harness-delegation.md, move the `JANISSARY_HARNESS` unset stop from "Run the caller's own harness, model, and effort" into "Stop when the tool is unavailable", so the guideline's before-anything-else check covers both conditions, and keep the exact status text `Status: blocked — JANISSARY_HARNESS is unset, so the caller's harness is unknown`. Leave a one-line back-reference in the original section. Keep the section heading, or update the `#stop-when-the-tool-is-unavailable` anchor links in both playbooks if it changes. In ai/tasks/feature/build-a-complex-feature.md, update the "Delegate each work step to a harness child" paragraph and the sentence before Step 0 item 1 so the gate checks both the tool and the variable. In ai/tasks/feature/build-a-feature.md Step 0, do the same for its pre-preparation check and keep its "unless a calling task's handoff skips both steps" exception. These ai/ files get no automated tests, so verify by reading all three and confirming each blocked status is reached before any prepare-workspace.md run, seeding, branch push, or pull request step.


* Correct the pull request description's claim that an older far host only lacks the model and effort variables, when it sets none of the three and so blocks every delegation from a harness running there.

Existing Issue: The description says an older far host "just doesn't set the model or effort variables until it's updated", but the far host builds `JANISSARY_HARNESS` in its own `harnessSpawnEnv` too, so an un-updated far host sets none of the three and the new guideline stops every playbook delegation from a harness there as blocked, and product/specs/harness.md "Harness identity variables" says remote harness tabs get the variables without naming this version limit. Severity: 4/10

Existing Risk: 4/10 - A user running a feature playbook in a harness on a not-yet-updated remote host expects delegation to work with default model settings, as the description implies, and instead gets a blocked run with no documented explanation.

Proposal Risk: 1/10 - The description and spec then state the real upgrade requirement, while the behavior stays as it is, a deliberate ceiling that still needs the host to be updated.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "correct the description's older-far-host limitation". In the pull request body's third paragraph, rewrite the sentence that begins "An older far host ignores the new fields" to say an older far host ignores the new spawn-frame fields and, because it builds the harness environment itself, sets none of `JANISSARY_HARNESS`, `JANISSARY_MODEL`, or `JANISSARY_EFFORT`, so the delegation guideline stops as blocked in a harness on that host until its Janissary is updated. In product/specs/harness.md, section "Harness identity variables", add one sentence stating the same limit. Don't change code: `farHarnessEnv` in src/remote/serve-harness-env.ts calls the far host's own `harnessSpawnEnv` in src/harness/scratch-dir.ts, which is where the version dependence comes from, and src/remote/pty-session.ts deliberately adds no version gate. Verify by reading those two functions against the new sentences.


* Resolve the complex-feature playbook's contradiction over whether the feature-map seeder runs as a harness child, which its new blanket delegation rule requires and its Step 0 still runs inline.

Existing Issue: build-a-complex-feature.md now says every step that runs another Janissary task runs as a harness child, and the guideline says running any `ai/tasks/` playbook is a harness launch, but Step 0 item 6 still says to "run" ai/tasks/feature/create-a-feature-map.md once, handing it the orchestrator's verified workspace preparation results, with no branch, head SHA, or launch named, and the plan's requirement 10 list of moved delegations leaves it out. Severity: 3/10

Existing Risk: 3/10 - An orchestrator that follows the blanket rule launches the seeder in a fresh child clone, where the handed-off preparation results describe a different checkout, so the seeder can record environment facts about the wrong workspace into the shared feature map that every later delegate trusts.

Proposal Risk: 1/10 - One explicit sentence settles how the step runs, and the remaining hazard is a later edit that changes it without updating that sentence.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "state how Step 0 runs the feature-map seeder". The plan's requirement 10 names the delegations that move to harness launches and doesn't include create-a-feature-map.md, so keep the seeder in the orchestrator's own workspace. In ai/tasks/feature/build-a-complex-feature.md Step 0 item 6, say the orchestrator executes the seeder itself in its own prepared workspace, as item 5 does with prepare-workspace.md, because the seeder's environment facts describe the orchestrator's checkout. In the "Delegate each work step to a harness child" paragraph, name both inline exceptions, workspace preparation and the feature-map seeder, so "every step below" no longer reads as covering them. In ai/guidelines/harness-delegation.md "Choose the delegate", add the general exception that a task whose purpose is the caller's own workspace or session runs inline, since prepare-workspace.md already contradicts the "always runs as a harness child" rule. These ai/ files get no automated tests, so verify by reading that paragraph, Step 0, and the guideline together.


* Document the new harness identity variables on the harness command's help page, beside the other environment variables it already lists.

Existing Issue: help/harness.md tells users which environment variables a harness launch gets, `CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS`, `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT`, and `JANISSARY_MEMORY`, and how `--model` and `--effort` behave, but says nothing about `JANISSARY_HARNESS`, `JANISSARY_MODEL`, and `JANISSARY_EFFORT`, which every harness tab now gets with or without MCP. Severity: 3/10

Existing Risk: 3/10 - Someone reading `help harness` doesn't learn that a tab can read its own harness, model, and effort, or that a launch on the defaults leaves the model and effort unset, so scripts and agents guess or rely on the spec alone.

Proposal Risk: 1/10 - The help paragraph can drift from the spec later, which the next update-pull-request pass over help pages would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "document the harness identity variables in help/harness.md". After the MCP and memory paragraphs in help/harness.md, add a short paragraph saying that every harness launch gets `JANISSARY_HARNESS` with its harness name, plus `JANISSARY_MODEL` and `JANISSARY_EFFORT` only when `--model` or `--effort` was given. Add that they're set with `--no-mcp` and `--offline` too and on remote hosts, that a harness never inherits them from the process that started it, and that the Codex configuration `janus init` installs passes them to Codex commands. Take the facts from product/specs/harness.md "Harness identity variables" so the two agree, and match the help page's existing style. Search `git grep -n "help/harness" -- src web/src scripts` for a test that pins the page's content and update it if one exists.


* Anchor the pull request description's behavior examples and verification steps to the code and tests that prove them, and make the example transcripts show the whole output they claim to show.

Existing Issue: None of the three Behavior examples blocks or the seven How to verify Do and Expect steps names the code path or test assertion that proves it, and the `env | grep JANISSARY_` transcripts show fewer lines than a real launch prints: the "Before" block omits the `JANISSARY_MEMORY` a default MCP launch gets, and both it and the `--no-mcp` block omit `JANISSARY_NODE` and `JANISSARY_PLAYWRIGHT`, which a sandboxed workspace or a browser launch adds. Severity: 3/10

Existing Risk: 3/10 - A reviewer can't check any example against the code, and a tester who runs the `--no-mcp` example in a workspaced tab sees extra `JANISSARY_` lines and may record a false failure.

Proposal Risk: 1/10 - The claims become checkable and the transcripts match real output, and what remains is a later code change moving an anchor, which the next update pass would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "anchor the description's examples and verification steps". Edit the pull request body only. Under Behavior examples, follow each block with the code and test that prove it. For the environment block, cite `harnessSpawnEnv` in src/harness/scratch-dir.ts, the "harnessSpawnEnv harness identity" cases in src/harness/scratch-dir.test.ts, and src/pty.test.ts "gives a harness launched without a model or effort neither of its parent's". For the OpenCode block, cite `checkEffort` in src/harness/delegation/admission.ts and src/harness/delegation/run.test.ts "admits an OpenCode effort with a model without consulting a variant list" and the "OpenCode effort conversion" case. For the playbook block, cite ai/tasks/feature/build-a-complex-feature.md Step 6 item 1. Change both `env | grep JANISSARY_` commands to `env | grep -E 'JANISSARY_(HARNESS|MODEL|EFFORT)='`, or show the complete real output. Then give each How to verify step its anchor. Steps 1 and 2 cite `finishSpawn` in src/harness/tab-spawn.ts and the "HarnessTabSpawn harness identity" cases in src/harness/tab-spawn.test.ts. Step 3 cites src/harness/scratch-dir.test.ts "names %s with and without MCP or a browser". Step 4 cites `HARNESS_DESCRIPTION` in src/harness/delegation/tool.ts and src/mcp/handler.test.ts "tells the caller to launch with its own harness, model, and effort right after the launch line". Step 5 cites the `withoutHarnessIdentity` call in `spawnPty` in src/pty.ts. Step 6 cites `checkEffort` and run.test.ts "refuses an OpenCode effort without a model, with or without capabilities". Step 7 cites `opencodeEffortRefusal` in src/harness/opencode-config.ts and src/harness/manager.test.ts "refuses an opencode --effort without --model before spawning". Change no code or tests.


* Make the OpenCode session selection's read-back refusal name only the model it still checks, now that the effort is no longer read back.

Existing Issue: `selectOpenCodeSession` now compares only the measured model, but its refusal still reads `OpenCode did not apply the requested model and effort.`, so a failed run's reason names an effort mismatch the code can no longer detect. Severity: 2/10

Existing Risk: 2/10 - A caller or user reading a failed run's reason chases an effort problem, for example by relaunching without an effort, when the session actually reported a different model.

Proposal Risk: 1/10 - Only a message string changes, and a test still asserting the old text fails loudly if it's missed.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "make the OpenCode read-back refusal name only the model". In `selectOpenCodeSession` in src/harness/delegation/opencode-session.ts, change the measured-model mismatch refusal to name the model, for example `OpenCode did not apply the requested model "<model>".`, matching the neighbouring `OpenCode refused model "<model>".`. Update the two assertions that pin the old text: src/harness/delegation/run.test.ts "settles the child as failed when the session reports a different model back" and the failed-run reason in src/remote/serve-mcp.test.ts. Confirm with `git grep -n "did not apply the requested model and effort"` that nothing else, including product/specs/harness.md, quotes it. Then run `npm --silent run check:diff -- --quiet`.
