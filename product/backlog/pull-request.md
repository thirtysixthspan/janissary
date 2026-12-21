<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Preserve visible Claude request details when the permission menu has no recognized heading.

Existing Issue: `claudePermissionPromptIdentity` falls back to the generic confirmation question when no known heading is visible, discarding request lines that are still on screen. Severity: 5/10

Existing Risk: 5/10 - A narrow terminal can leave two visibly different requests with the same badge identity or re-badge the same read request when its heading scrolls out of view.

Proposal Risk: 2/10 - Captures that clip every distinguishing request line can still leave consecutive requests indistinguishable.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "preserve visible Claude request details without a recognized prompt heading". In `src/harness/claude-permission-gate.ts`, use the live menu and prompt boundaries to retain visible request lines above the generic confirmation question when the heading is missing or unfamiliar. Compare overlapping prompt content when the terminal clips only the heading. Keep task-list output and adjacent transcript text outside the identity. In `src/harness/busy-status.test.ts`, cover a read prompt followed by successful delegation delivery and a first post-delivery capture with a different visible command and the same confirmation question and choices. Also cover the same command losing only its heading and preserve the existing continuing-gate and intervening-ready tests.


* Keep Codex permission request text that resembles another overlay title in the badge identity.

Existing Issue: `codexPermissionPromptIdentity` chooses the last title-like line before the highlighted option without matching the title's family to the option, so a request body line ending in `needs your approval.` can hide the actual title and preceding request details. Severity: 4/10

Existing Risk: 4/10 - A hidden caller can stay quiet at a different recognized command or edit request if only text before the title-like line changes.

Proposal Risk: 2/10 - A capture that omits the real overlay header can still provide incomplete evidence for badge tracking.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "anchor the Codex badge identity to the recognized overlay family". In `src/harness/codex-permission-gate.ts`, tie badge extraction to a complete title, family-compatible highlighted option, and footer match. Prefer the recognized overlay over nested title-like request text. Keep the existing approval decisions and add a fixture in `src/harness/codex-permission-gate.test.ts` with two recognized command requests whose details change above a shared title-like body line. In `src/harness/busy-status.test.ts`, verify that the hidden caller badges on the first replacement capture after successful delivery and that a repeated capture keeps the same escalation.


* Preserve OpenCode request text when stripping sidebar content from the badge identity.

Existing Issue: `opencodePermissionPromptIdentity` splits every rendered row at the first run of eight spaces, so indentation or padding within a request can erase visible details before comparison. Severity: 5/10

Existing Risk: 5/10 - Distinct OpenCode requests can inherit a cleared badge and leave a hidden caller waiting without an escalation.

Proposal Risk: 2/10 - Very narrow captures can still clip the distinguishing text before it reaches the application.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "preserve OpenCode prompt contents when excluding the sidebar". In `src/harness/opencode-permission-gate.ts`, isolate the active panel using its structure and any identifiable sidebar boundary, then retain visible request details including indented continuations and internal whitespace. Keep the confirm and submit shortcut hints outside the badge identity. In `src/harness/opencode-permission-gate.test.ts`, cover a detail that changes after a run of eight spaces and preserve the sidebar and borderless detector cases. In `src/harness/busy-status.test.ts`, verify that the replacement badges immediately after delivery and that changing only the sidebar leaves a continuing read prompt quiet.
