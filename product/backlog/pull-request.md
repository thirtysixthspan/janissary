<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Apply the plan's path-withholding transform at the plugin publication boundary as well as the decode boundary.

Existing Issue: `src/plugins/topic-actions.ts` publishes a remote reply straight to the databases topic without calling `withholdRemotePaths`, so the second boundary the plan and description promise is missing and the test that claims to check it never puts a peer path in the reply. Severity: 7/10

Existing Risk: 6/10 - The decoder currently blanks peer paths on real frames, but any result that reaches the plugin through another route is published with a far-host path that the SQL tab can register as a local download or notification link, leaking a path outside the harness store.

Proposal Risk: 2/10 - Adding the shared transform before publish makes the publication boundary independent of decoder coverage, with no change to how staged artifacts are detected: an already blanked path stays blank, and a staged local path created on the near side is untouched.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "apply withholdRemotePaths at the plugin publication boundary". Import `withholdRemotePaths` from `src/protocol/database.ts` in `src/plugins/topic-actions.ts` and pass every successful `reply.result` through it immediately before `publish`, leaving the refusal result unchanged. In `src/plugins/topics.test.ts`, change the remote console-result case to supply a far-host file such as `/srv/ws/result.txt` in the mocked reply and assert the published result carries an empty `report.file` and no far-host path in its serialized form, and add the same assertion for an export reply; replace the present assertion against a string the fixture never contains. Keep `src/protocol/database.test.ts` and the frame decoder's withholding cases untouched.
