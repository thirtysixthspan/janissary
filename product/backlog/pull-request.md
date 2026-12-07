<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Clear the documentation debt in the completed repair plan: scope its grep for the removed identity alias to the source tree so the documented verification can pass.

Existing Issue: The completed plan's Requirement 3 and Verification both require an unscoped `git grep -n RemoteChildIdentity` to come back empty, but the plan file itself contains that name, so the check reports the plan at every commit that includes it. Severity: 2/10

Existing Risk: 2/10 - A later reader or agent re-running the plan's verification sees a match and either concludes the dead alias survived or learns that the plan's checks cannot be trusted, which is exactly the drift the repair set out to close.

Proposal Risk: 1/10 - Scoping the grep to the source tree makes the check accurate; the only residual risk is that editing a completed plan changes a historical record, which is harmless because the record is being corrected rather than rewritten.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "scope the completed plan's identity-alias grep to the source tree". In product/plans/complete/remove-remote-child-identity.md, Requirement 3 and the Verification paragraph both assert that an unscoped `git grep -n RemoteChildIdentity` finds no occurrence and prints nothing. The plan file always contains the term itself, so scope both commands to the source tree, for example `git grep -n RemoteChildIdentity -- src`, or reword them to say the only remaining match is the plan's own text. Leave the rest of the plan, including its line references and design decisions, untouched. Verification: at the branch head `git grep -n RemoteChildIdentity -- src` prints nothing, and the plan no longer claims an unscoped grep is empty.
