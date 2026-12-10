# documentation

## ready

## development

* open (6/10) — Of 76 user-visible facts, 74 are correct, one is missing and one is wrong. The wrong fact is the editor's size ceiling: the docs say `edit` refuses files over 2 MB and show `edit: data.json is 4.7M — too large to edit in-app (limit 2.0 MB).`, while `src/openers/editor.ts` sets `EDITOR_MAX_BYTES = 16 * 1024 * 1024` and the shipped refusal reads `limit 16 MB`. That wrong 2 MB wording also appears in `documentation/user-documentation/command-bar/quick-open.md` and `documentation/user-documentation/tab-types/scripts.md`. The missing fact is that references served to the plain-text editor are rechecked as strict UTF-8 with no NUL bytes, so binary content is refused even when opened through `edit` or Quick Open. Correct the limit and add the text policy in `documentation/user-documentation/tab-types/opening-files.md`, fix the same limit in `quick-open.md` and `scripts.md`, and optionally mirror both in `help/edit.md`; no new page or `help/commands.md` row is needed. Ground truth: `product/specs/open.md`, `src/openers/editor.ts`, `src/openers/size.ts`, `src/mcp/file-target.ts`.

* scripts-tab (5/10) — Of 71 user-visible facts, 70 are correct, none missing and one wrong. `documentation/user-documentation/tab-types/scripts.md` says the editor has a two-megabyte limit and shows `edit: <name>.rs is <size> — too large to edit in-app (limit 2.0 MB).`, and `documentation/user-documentation/tab-types/opening-files.md` repeats `(limit 2.0 MB)`, but `src/openers/editor.ts` sets `EDITOR_MAX_BYTES = 16 * 1024 * 1024` and `src/openers/size.ts` renders `limit 16 MB`. Fix both existing pages to state 16 MB and use the verbatim `limit 16 MB` refusal; no new page, `help/scripts.md` change or `help/commands.md` row is needed. Ground truth: `product/specs/scripts-tab.md`, `src/plugins/scripts/activate.ts`, `src/schedule/system/runscript-files.ts`, `src/openers/editor.ts`. The same wrong limit is also recorded under the `open` gap.

* agent-questions (3/10) — Of 63 user-visible facts, 52 are correct, 11 are missing and none are wrong. Every missing fact is in caller-routed questions: `question` with `audience` set to `caller` gets only one terse sentence in `help/mcp.md`; nothing documents that the question shows no panel and is typed into the caller harness terminal as one structured prompt carrying the run ID, question ID, kind, question text and option fields, that it is serialized with the caller's run events so a question and an event never merge, that the call waits for the caller's `harness` tool `answer` action naming the pending questionId where a wrong ID, settled question or refused answer leaves it pending, that abort releases it even mid-delivery, that a nested child reaches its immediate caller, or that routing uses the asking harness's own session rather than `tab`. The verbatim refusals are also undocumented: `audience must be "caller" when present.`, `audience caller needs a delegated child session.`, `audience caller needs a delegated child tab.`, `The delegated run has ended.`, and `The delegated caller is not reachable.`. Add a caller-routed-questions section to `documentation/user-documentation/advanced-agents/mcp-server.md` (or expand `advanced-agents/harness.md`) and expand the terse line in `help/mcp.md` plus the MCP section of `help/question.md`; no new help page or command-table row is needed. Ground truth: `product/specs/agent-questions.md`, `src/mcp/tools.ts`, `src/mcp/question-tool.ts`, `src/harness/delegation/caller-question.ts`.

* editor-tab (3/10) — Of 69 user-visible facts, 66 are correct, three are missing and none are wrong. The missing facts are that pressing `Cmd+F` again inside the `Search buffer` input selects the whole query so typing replaces it, that the editor refuses files above 16 MiB with `edit: <file> is <size> — too large to edit in-app (limit 16 MB).`, and that an existing target must decode as strict UTF-8 with no NUL bytes or binary content is refused. Add the find-reselect note to the Find a line section and the 16 MiB ceiling plus UTF-8/NUL refusal to the opening or saving section of `documentation/user-documentation/tab-types/editor.md`, and optionally mirror them in `help/edit.md`; no new page or `help/commands.md` row is needed. Ground truth: `product/specs/editor-tab.md`, `web/src/shared/line-find/LineFind.tsx`, `src/openers/editor.ts`, `src/mcp/file-target.ts`. The wrong 2 MB limit quoted in other pages is tracked under the `open` gap.

* models-tab (3/10) — Of 48 user-visible facts, 47 are correct, one is missing and none are wrong. The missing fact is the resizable table columns: the Model, Name and Harness headings have a resize handle on the right edge, hovering shows a horizontal resize cursor and accent line, dragging changes the heading and every row's cell width together while the line thickens, the heading name sets a minimum width, widening scrolls the table sideways, and widths last only while the tab is open and are not saved. Neither `documentation/user-documentation/tab-types/models.md` nor `help/models.md` mentions any of this. Add a short resizable-columns paragraph to the existing user page and a matching sentence to `help/models.md`; the `help/commands.md` rows for `models`, `models left` and `models right` need no change. Ground truth: `product/specs/models-tab.md`, `web/src/plugins/models/ModelsTab.tsx`, `web/src/plugins/models/ColumnResizeHandle.tsx`, `web/src/plugins/models/column-template.ts`, `web/src/plugins/models/models.css`.

* monitoring (3/10) — Of 48 user-visible facts, 47 are correct, one is missing and none are wrong. The missing fact is the negative guarantee that native zsh input is not modified while inline suggestions and monitor-question replies render into the shell's visible output. Add a short note to the What a monitor sees section of `documentation/user-documentation/automation/monitoring.md`; no new page, `help/monitor.md` change or `help/commands.md` row is needed. Ground truth: `product/specs/monitoring.md`, `src/monitor/manager.ts`, `src/monitor/reply-format.ts`, `web/src/ReportingSection.tsx`.

* pull-request-review (3/10) — Of 42 user-visible facts, 41 are correct, one is missing and none are wrong. The missing fact is the delegation preflight: before preparing its own workspace, a feature workflow that delegates confirms both that it can launch delegates and that it knows which harness it runs in, and if either is missing it stops as blocked without preparing anything, pushing a branch or opening a pull request. Add this edge-case error condition to the Reviews inside a feature build and Focused reviews and resolution reviews sections of `documentation/user-documentation/workflows/pull-request-review.md`; no new page or help change is needed. Ground truth: `product/specs/pull-request-review.md`, `ai/tasks/feature/build-a-complex-feature.md`, `ai/guidelines/harness-delegation.md`.

* remote-server (3/10) — Of 47 user-visible facts, 45 are correct, two are missing and none are wrong. The missing facts are that remote `open`/`edit` tool calls refuse a file over 16 MiB with `limit 16 MB`, and that a delegated harness child launched through the `harness` MCP tool from a remote tab runs in a leased run clone owned by the far host, appears as a harness tab in the caller's group without stealing focus, and settles as `cancelled` with `Child tab closed.` when that tab closes. Add the 16 MiB refusal to the file-from-a-harness section of `documentation/user-documentation/advanced-agents/mcp-server.md` and `help/mcp.md`, and a short remote-delegation subsection to `documentation/user-documentation/advanced-agents/remote-agents.md` with a matching note in `help/mcp.md`; no new page or `help/commands.md` row is needed. Ground truth: `product/specs/remote-server.md`, `src/openers/editor.ts`, `src/mcp/file-target.ts`, `src/harness/delegation/local-launch.ts`.

* scheduling (3/10) — Of 47 user-visible facts, 44 are correct, three are missing and none are wrong. The missing facts are that a corrupt or unsupported `.janissary/system-schedules.json` prints `System schedules could not load: …` to stderr while startup continues, that a Git exclusion setup failure prints `System schedule paths could not be excluded from Git: …` to stderr without stopping startup, cataloging or reads, and that runscript parsing preserves inline shell comments while dropping only blank lines and full-line `#` lines. Add the two stderr messages to the system-schedules section of `documentation/user-documentation/automation/scheduling.md` and `help/schedule.md`, and the inline-comment detail to the runscript paragraph of `documentation/user-documentation/command-bar/commands.md` and `help/scripts.md`; the `help/commands.md` rows need no change. Ground truth: `product/specs/scheduling.md`, `src/schedule/system/manager.ts`, `src/schedule/system/local-exclude.ts`, `src/schedule/system/runscript.ts`.

* sidebars (3/10) — Of 40 user-visible facts, 39 are correct, one is missing and none are wrong. The missing fact is that sidebars stay outside both center panes, keep their widths when the center splits or collapses, and do not share the center divider's 15–85% clamp, so the 180px-to-half-viewport sidebar drag clamp and the center clamp are independent. Add one sentence near the resize and split discussion in `documentation/user-documentation/getting-started/tabs.md`; no new page, `help/layout.md` change or `help/commands.md` row is needed. Ground truth: `product/specs/sidebars.md`, `web/src/Sidebar.tsx`, `web/src/CenterActionArea.tsx`, `src/commands/layout.ts`.

* tab-plugins (3/10) — Of 51 user-visible facts, 46 are correct, five are missing and none are wrong. The missing facts are edge-case limits: the 1000 ms server activation deadline, the 5000 ms per-opener/command/intent handler deadline with reason `handler timed out after 5000 ms`, the five-second client chunk load-and-mount timeout that disables the plugin tab, the cap of 256 outstanding queue receipts per tab, and the refusal `Cannot start a terminal with zsh hooks: the nonce is not 32 lowercase hex characters.`. Add a short limits-and-timeouts paragraph to `documentation/user-documentation/command-bar/plugins.md` and a matching note in `help/plugins.md`; no new page or `help/commands.md` row is needed. Ground truth: `product/specs/tab-plugins.md`, `src/plugins/host.ts`, `src/plugins/guard.ts`, `src/tab/plugin-terminals.ts`.

* task-picker (3/10) — Of 70 user-visible facts, 66 are correct, four are missing and none are wrong. The missing facts are that the PR-issue repair never edits the PR title, that `fix-build` has completion statuses `Status: complete; PR open` and `Status: complete; merged to master` beyond the documented `complete; no failure on master`, and that `fix-build` completes only after focused failures, the production build and the full local hard gate pass, then GitHub checks on the published head or its current merge commit. Add these to the existing fix-build and work-pull-request-issue paragraphs of `documentation/user-documentation/command-bar/tasks.md`, with the verbatim status strings and title rule; no new page or help change is needed. Ground truth: `product/specs/task-picker.md`, `ai/tasks/workspace/fix-build.md`, `ai/tasks/feature/work-pull-request-issue.md`.

* testing (3/10) — Of 78 user-visible facts, 77 are correct, one is missing and none are wrong. The missing fact is the alternative base-ref spelling `--base=<ref>`: `scripts/base-ref.mjs` accepts both `--base <ref>` and `--base=<ref>`, but `documentation/user-documentation/command-bar/checking-your-changes.md` documents only the space form and no help page mentions the equals form. Add `--base=<ref>` alongside `--base <ref>` in the base-ref section of that existing page; `documentation/user-documentation/command-bar/tasks.md` already covers the quiet flags and needs no change, and no new page or help/command-table row is needed. Ground truth: `product/specs/testing.md`, `scripts/base-ref.mjs`, `scripts/check-diff.mjs`.

## deferred

## declined

## resolved

* workspaced-agent — documented in documentation/user-documentation/advanced-agents/tokens.md, documentation/user-documentation/advanced-agents/workspacing.md, documentation/user-documentation/getting-started/tabs.md (removed 2026-12-06)

* testing — documented in documentation/user-documentation/command-bar/checking-your-changes.md, documentation/user-documentation/command-bar/tasks.md (removed 2026-12-06)

* tabs — documented in documentation/user-documentation/getting-started/tabs.md, help/tab.md (removed 2026-12-06)

* subagent — documented in documentation/user-documentation/advanced-agents/remote-agents.md, help/subagent.md (removed 2026-12-06)

* scheduling — documented in documentation/user-documentation/automation/scheduling.md, help/schedule.md, help/schedules.md (removed 2026-12-06)

* roles — documented in documentation/user-documentation/tab-types/roles.md, help/roles.md (removed 2026-12-06)

* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-12-06)

* open — documented in documentation/user-documentation/tab-types/opening-files.md, help/open.md, help/commands.md (removed 2026-12-06)

* notifications — documented in documentation/user-documentation/tab-types/notifications.md, documentation/user-documentation/getting-started/configuration.md, documentation/user-documentation/tab-types/models.md (removed 2026-12-06)

* monitoring — documented in documentation/user-documentation/automation/monitoring.md (removed 2026-12-06)

* mcp-server — documented in documentation/user-documentation/advanced-agents/mcp-server.md, help/mcp.md, help/question.md, help/harness.md, help/memory.md (removed 2026-12-06)

* markdown-rendering — documented in documentation/user-documentation/advanced-agents/markdown-rendering.md (removed 2026-12-06)

* history — documented in documentation/user-documentation/command-bar/history.md (removed 2026-12-06)

* harness — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/tab-types/sessions.md (removed 2026-12-06)

* diff-tab — documented in documentation/user-documentation/tab-types/diff-tab.md, documentation/user-documentation/tab-types/diff.md, help/diff.md (removed 2026-12-06)

* database — documented in documentation/user-documentation/command-bar/database.md, help/db.md (removed 2026-12-06)

* connection — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md, help/commands.md (removed 2026-12-06)

* agent-questions — documented in documentation/user-documentation/advanced-agents/agent-questions.md, help/question.md, documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-06)

* agent-memory — documented in documentation/user-documentation/advanced-agents/agent-memory.md, help/memory.md (removed 2026-12-06)

* agent-command — documented in documentation/user-documentation/advanced-agents/agent-command.md (removed 2026-12-06)

* activity-log — documented in documentation/user-documentation/getting-started/activity-log.md (removed 2026-12-06)

* acp — documented in documentation/user-documentation/advanced-agents/acp-agent.md, documentation/user-documentation/command-bar/tab-completion.md, documentation/user-documentation/tab-types/roles.md, help/ask.md, help/keys.md, help/tell.md (removed 2026-12-06)

* web-search — documented in help/web.md, documentation/user-documentation/tab-types/notifications.md (removed 2026-12-06)

* video-tab — documented in documentation/user-documentation/tab-types/video-player.md, help/video.md (removed 2026-12-06)

* task-picker — documented in documentation/user-documentation/command-bar/tasks.md, documentation/user-documentation/workflows/product-development.md, documentation/user-documentation/workflows/pull-request-review.md, documentation/user-documentation/workflows/updating-a-pull-request.md (removed 2026-12-06)

* ssh-tab — documented in documentation/user-documentation/advanced-agents/harness.md (removed 2026-12-06)

* ssh-config-host-patterns — documented in help/hosts.md, documentation/user-documentation/tab-types/hosts.md (removed 2026-12-06)

* sql-database — documented in documentation/user-documentation/tab-types/sql-browser.md, documentation/user-documentation/tab-types/opening-files.md, documentation/user-documentation/tab-types/file-navigator.md (removed 2026-12-06)

* shell-tab — documented in documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/getting-started/tabs.md (removed 2026-12-06)

* sessions-tab — documented in documentation/user-documentation/tab-types/sessions.md, help/sessions.md (removed 2026-12-06)

* scripts-tab — documented in documentation/user-documentation/tab-types/scripts.md (removed 2026-12-06)

* sandbox — documented in documentation/user-documentation/advanced-agents/workspacing.md, documentation/user-documentation/advanced-agents/harness.md (removed 2026-12-06)

* remote-server — documented in documentation/user-documentation/advanced-agents/remote-agents.md, documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-06)

* quit-confirmation — documented in documentation/user-documentation/command-bar/commands.md (removed 2026-12-06)

* pull-request-updating — documented in documentation/user-documentation/workflows/updating-a-pull-request.md (removed 2026-12-06)

* pdf-tab — documented in documentation/user-documentation/tab-types/pdf-viewer.md (removed 2026-12-06)

* models-tab — documented in documentation/user-documentation/tab-types/models.md, help/models.md (removed 2026-12-06)

* hosts-tab — documented in documentation/user-documentation/tab-types/hosts.md, help/hosts.md (removed 2026-12-06)

* harness-recording — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/tab-types/recording-player.md, documentation/user-documentation/automation/monitoring.md, help/commands.md (removed 2026-12-06)

* file-navigator-tab — documented in documentation/user-documentation/tab-types/file-navigator.md (removed 2026-12-06)

* embedded-web-page — documented in documentation/user-documentation/tab-types/web-pages.md (removed 2026-12-06)

* editor-tab — documented in documentation/user-documentation/tab-types/editor.md (removed 2026-12-06)

* connections-tab — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md (removed 2026-12-06)

* commands-tab — documented in help/commands.md, documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/tab-types/commands.md (removed 2026-12-06)

* command-queue — documented in documentation/user-documentation/command-bar/queue.md (removed 2026-12-06)
* clipboard-history — documented in documentation/user-documentation/command-bar/clipboard.md, help/commands.md (removed 2026-12-06)
* audio-tab — documented in documentation/user-documentation/tab-types/audio-player.md (removed 2026-12-06)
* application-commands — documented in documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/command-bar/plugins.md, documentation/user-documentation/advanced-agents/markdown-rendering.md, documentation/developer-documentation/tab-plugins.md (removed 2026-12-06)
* transcript — spec corrected to shipped behavior in product/specs/transcript.md; user documentation already matched (removed 2026-12-06)
* workspaced-agent — documented in documentation/user-documentation/advanced-agents/workspaced-agent.md, documentation/user-documentation/advanced-agents/tokens.md (removed 2026-12-06)
* websocket-rpc — documented in documentation/user-documentation/getting-started/startup.md, documentation/user-documentation/getting-started/sleep-and-resume.md, documentation/user-documentation/getting-started/tabs.md (removed 2026-12-06)
* web-search — documented in documentation/user-documentation/advanced-agents/mcp-server.md, help/web.md (removed 2026-12-06)
* web-fetch — documented in documentation/user-documentation/advanced-agents/mcp-server.md, documentation/user-documentation/advanced-agents/acp-agent.md, help/web.md (removed 2026-12-06)
* video-tab — documented in documentation/user-documentation/tab-types/video-player.md, help/video.md (removed 2026-12-06)
* task-picker — documented in documentation/user-documentation/command-bar/tasks.md, documentation/user-documentation/workflows/pull-request-review.md (removed 2026-12-06)
* tabs — documented in documentation/user-documentation/getting-started/tabs.md (removed 2026-12-06)
* tab-plugins — documented in documentation/user-documentation/command-bar/plugins.md, documentation/user-documentation/getting-started/keyboard.md, help/keys.md (removed 2026-12-06)
* tab-navigator — documented in documentation/user-documentation/command-bar/tab-navigator.md (removed 2026-12-06)
* tab-completion — documented in documentation/user-documentation/command-bar/tab-completion.md, help/keys.md (removed 2026-12-06)
* subagent — documented in help/subagent.md (removed 2026-12-06)
* state-directory — documented in documentation/user-documentation/getting-started/configuration.md, documentation/user-documentation/getting-started/startup.md, help/memory.md, help/hosts.md (removed 2026-12-06)
* ssh-tab — documented in documentation/user-documentation/advanced-agents/harness.md, help/ssh.md (removed 2026-12-06)
* ssh-config-host-patterns — documented in help/hosts.md (removed 2026-12-06)
* sql-database — documented in documentation/user-documentation/tab-types/sql-browser.md, documentation/user-documentation/tab-types/file-navigator.md, documentation/user-documentation/tab-types/opening-files.md, help/sql.md (removed 2026-12-06)
* sleep-and-resume — documented in documentation/user-documentation/getting-started/sleep-and-resume.md (removed 2026-12-06)
* sidebars — documented in documentation/user-documentation/getting-started/tabs.md, help/tab.md (removed 2026-12-06)
* shell-tab — documented in documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/advanced-agents/acp-agent.md, help/ask.md, help/tell.md, help/subagent.md (removed 2026-12-06)
* shell — documented in documentation/user-documentation/command-bar/shell.md (removed 2026-12-06)
* sessions-tab — documented in documentation/user-documentation/tab-types/sessions.md, help/sessions.md (removed 2026-12-06)
* send — documented in documentation/user-documentation/command-bar/send.md (removed 2026-12-06)
* search-tab — documented in documentation/user-documentation/command-bar/project-search.md, documentation/user-documentation/getting-started/configuration.md (removed 2026-12-06)
* scripts-tab — documented in documentation/user-documentation/tab-types/scripts.md (removed 2026-12-06)
* script-runner — documented in documentation/user-documentation/command-bar/tasks.md, documentation/user-documentation/advanced-agents/workspacing.md (removed 2026-12-06)
* scheduling — documented in documentation/user-documentation/automation/scheduling.md, help/schedule.md, help/schedules.md (removed 2026-12-06)
* sandbox — documented in documentation/user-documentation/advanced-agents/workspacing.md (removed 2026-12-06)
* root-path — documented in documentation/user-documentation/getting-started/tabs.md (removed 2026-12-06)
* roles — documented in documentation/user-documentation/tab-types/roles.md, documentation/user-documentation/automation/monitoring.md (removed 2026-12-06)
* remote-server — documented in documentation/user-documentation/advanced-agents/remote-agents.md, documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-06)
* quit-confirmation — documented in documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/tab-types/image-viewer.md (removed 2026-12-06)
* quick-open — documented in documentation/user-documentation/command-bar/quick-open.md (removed 2026-12-06)
* pull-request-updating — documented in documentation/user-documentation/workflows/updating-a-pull-request.md (removed 2026-12-05)
* pull-request-testing — documented in documentation/user-documentation/workflows/testing-a-pull-request.md, documentation/user-documentation/workflows/pull-request-review.md (removed 2026-12-05)
* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md, documentation/user-documentation/command-bar/tasks.md (removed 2026-12-05)
* profiles — documented in documentation/user-documentation/automation/profiles.md (removed 2026-12-05)
* pdf-tab — documented in documentation/user-documentation/tab-types/pdf-viewer.md (removed 2026-12-05)
* open — documented in documentation/user-documentation/tab-types/opening-files.md, help/open.md (removed 2026-12-05)
* notifications — documented in documentation/user-documentation/tab-types/notifications.md, documentation/user-documentation/advanced-agents/acp-agent.md, documentation/user-documentation/tab-types/roles.md (removed 2026-12-05)
* monitoring — documented in documentation/user-documentation/automation/monitoring.md, help/commands.md (removed 2026-12-05)
* models-tab — documented in documentation/user-documentation/tab-types/models.md, help/models.md, documentation/user-documentation/advanced-agents/tokens.md (removed 2026-12-05)
* mcp-server — documented in documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-05)
* markdown-tab — documented in documentation/user-documentation/tab-types/markdown-preview.md (removed 2026-12-05)
* markdown-rendering — documented in documentation/user-documentation/advanced-agents/markdown-rendering.md, documentation/user-documentation/command-bar/connections.md (removed 2026-12-05)
* layout — documented in help/layout.md, documentation/user-documentation/command-bar/commands.md (removed 2026-12-05)
* launcher — documented in documentation/user-documentation/tab-types/launcher.md, help/launcher.md (removed 2026-12-05)
* keyboard-navigation — documented in documentation/user-documentation/getting-started/keyboard.md, help/keys.md (removed 2026-12-05)
* image-tab — documented in documentation/user-documentation/tab-types/image-viewer.md (removed 2026-12-05)
* hosts-tab — documented in documentation/user-documentation/tab-types/hosts.md, help/hosts.md (removed 2026-12-05)
* history — documented in documentation/user-documentation/command-bar/history.md (removed 2026-12-05)
* harness-recording — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/tab-types/recording-player.md, documentation/user-documentation/getting-started/configuration.md, documentation/user-documentation/getting-started/tabs.md (removed 2026-12-05)
* harness — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/tab-types/sessions.md (removed 2026-12-05)
* file-navigator-tab — documented in documentation/user-documentation/tab-types/file-navigator.md, help/files.md (removed 2026-12-05)
* file-head-tail — documented in help/file.md (removed 2026-12-05)
* file-exists — documented in help/file.md (removed 2026-12-05)
* embedded-web-page — documented in documentation/user-documentation/tab-types/web-pages.md, documentation/user-documentation/tab-types/launcher.md (removed 2026-12-05)
* editor-tab — documented in documentation/user-documentation/tab-types/editor-git-sync.md, documentation/user-documentation/tab-types/editor.md, documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/tab-types/editor-persona-query.md (removed 2026-12-05)
* editor-plugins — documented in documentation/user-documentation/tab-types/editor.md, documentation/user-documentation/command-bar/plugins.md, help/keys.md, help/plugins.md (removed 2026-12-05)
* diff-tab — documented in documentation/user-documentation/tab-types/diff-tab.md, documentation/user-documentation/tab-types/diff.md, help/diff.md (removed 2026-12-05)
* database — documented in documentation/user-documentation/command-bar/database.md (removed 2026-12-05)
* conversations — documented in documentation/user-documentation/tab-types/conversations.md, help/conversations.md (removed 2026-12-05)
* context-menu — documented in documentation/user-documentation/getting-started/context-menus.md (removed 2026-12-05)
* connections-tab — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md, help/connection.md (removed 2026-12-05)
* connection — documented in documentation/user-documentation/command-bar/connections.md (removed 2026-12-05)
* comments — documented in documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/automation/scheduling.md (removed 2026-12-05)
* commands-tab — documented in documentation/user-documentation/tab-types/commands.md, help/commands.md, documentation/user-documentation/command-bar/commands.md (removed 2026-12-05)
* command-queue — documented in documentation/user-documentation/command-bar/queue.md, documentation/user-documentation/getting-started/tabs.md (removed 2026-12-05)
* clipboard-history — documented in documentation/user-documentation/command-bar/clipboard.md, help/clipboard.md (removed 2026-12-05)
* cli — documented in documentation/user-documentation/getting-started/startup.md, documentation/user-documentation/workflows/creating-a-new-project.md (removed 2026-12-05)
* clear — documented in help/clear.md, documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/command-bar/shell.md (removed 2026-12-05)
* browser — documented in documentation/user-documentation/command-bar/browser.md, help/commands.md (removed 2026-12-05)
* audio-tab — documented in documentation/user-documentation/tab-types/audio-player.md, help/keys.md (removed 2026-12-05)
* application-themes — documented in documentation/user-documentation/command-bar/commands.md (removed 2026-12-05)
* application-config — documented in documentation/user-documentation/getting-started/configuration.md, documentation/user-documentation/getting-started/activity-log.md, documentation/user-documentation/getting-started/startup.md, documentation/user-documentation/advanced-agents/harness.md (removed 2026-12-05)
* application-commands — documented in documentation/user-documentation/tab-types/commands.md, documentation/user-documentation/command-bar/commands.md, help/commands.md (removed 2026-12-05)
* agents — documented in documentation/user-documentation/getting-started/agents.md (removed 2026-12-05)
* agent-questions — documented in documentation/user-documentation/advanced-agents/agent-questions.md, documentation/user-documentation/advanced-agents/mcp-server.md, help/question.md (removed 2026-12-05)
* agent-memory — documented in documentation/user-documentation/advanced-agents/agent-memory.md, documentation/user-documentation/advanced-agents/mcp-server.md, documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/advanced-agents/acp-agent.md, help/memory.md (removed 2026-12-05)
* agent-guidance — documented in documentation/user-documentation/workflows/pull-request-review.md, documentation/user-documentation/command-bar/tasks.md, documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-05)
* agent-command — documented in documentation/user-documentation/advanced-agents/agent-command.md (removed 2026-12-05)
* acp-records — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md, documentation/user-documentation/advanced-agents/agent-command.md, documentation/user-documentation/advanced-agents/acp-agent.md, help/subagent.md, documentation/user-documentation/tab-types/editor-persona-query.md (removed 2026-12-05)
* acp — documented in documentation/user-documentation/advanced-agents/acp-agent.md, documentation/user-documentation/tab-types/roles.md, documentation/user-documentation/advanced-agents/remote-agents.md, documentation/user-documentation/automation/monitoring.md, documentation/developer-documentation/tab-plugins.md (removed 2026-12-05)
* application-config — documented in documentation/user-documentation/getting-started/configuration.md (removed 2026-11-29)
* mcp-server — documented in documentation/user-documentation/advanced-agents/mcp-server.md, help/mcp.md, help/question.md (removed 2026-11-29)
* agent-questions — documented in documentation/user-documentation/advanced-agents/agent-questions.md (removed 2026-11-29)
* web-fetch — documented in help/web.md (removed 2026-11-26)
* transcript — documented in documentation/user-documentation/getting-started/keyboard.md, documentation/user-documentation/getting-started/tabs.md (removed 2026-11-26)
* tab-plugins — documented in documentation/user-documentation/command-bar/plugins.md (removed 2026-11-26)
* subagent — documented in help/subagent.md (removed 2026-11-26)
* state-directory — documented in documentation/user-documentation/getting-started/startup.md, documentation/user-documentation/getting-started/configuration.md (removed 2026-11-26)
* ssh-tab — documented in documentation/user-documentation/advanced-agents/harness.md, help/ssh.md (removed 2026-11-26)
* shell-tab — documented in documentation/user-documentation/command-bar/shell.md (removed 2026-11-26)
* search-tab — documented in documentation/user-documentation/command-bar/project-search.md (removed 2026-11-26)
* pull-request-updating — documented in documentation/user-documentation/workflows/updating-a-pull-request.md (removed 2026-11-26)
* pull-request-testing — documented in documentation/user-documentation/workflows/testing-a-pull-request.md (removed 2026-11-26)
* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-11-26)
* models-tab — documented in documentation/user-documentation/tab-types/models.md, help/models.md (removed 2026-11-26)
* keyboard-navigation — documented in documentation/user-documentation/getting-started/keyboard.md, help/keys.md (removed 2026-11-26)
* hosts-tab — documented in help/hosts.md (removed 2026-11-25)
* harness-recording — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/tab-types/recording-player.md, documentation/user-documentation/getting-started/design-principles.md (removed 2026-11-25)
* harness — documented in documentation/user-documentation/advanced-agents/harness.md, help/harness.md (removed 2026-11-25)
* file-head-tail — documented in help/file.md (removed 2026-11-25)
* database — documented in help/commands.md (removed 2026-11-25)
* connections-tab — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md (removed 2026-11-25)
* commands-tab — already resolved by the application-commands fix in documentation/user-documentation/tab-types/commands.md (removed 2026-11-25)
* cli — documented in documentation/user-documentation/getting-started/startup.md (removed 2026-11-25)
* application-state — documented in documentation/user-documentation/getting-started/startup.md (removed 2026-11-25)
* application-config — documented in documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/tab-types/recording-player.md (removed 2026-11-25)
* application-commands — documented in documentation/user-documentation/tab-types/commands.md, documentation/user-documentation/command-bar/commands.md, help/notify.md (removed 2026-11-25)
* agent-questions — documented in documentation/user-documentation/advanced-agents/agent-questions.md, help/question.md (removed 2026-11-25)
* agent-command — documented in documentation/user-documentation/advanced-agents/agent-command.md (removed 2026-11-25)
* activity-log — documented in documentation/user-documentation/getting-started/activity-log.md, documentation/user-documentation/getting-started/configuration.md (removed 2026-11-25)
* acp — documented in documentation/user-documentation/tab-types/roles.md, documentation/user-documentation/advanced-agents/acp-agent.md, help/ask.md, help/tell.md (removed 2026-11-25)
* subagent — documented in help/subagent.md; record answer and connections `Partial` note were already resolved by an earlier commit (removed 2026-11-23)
* state-directory — documented in help/hosts.md (removed 2026-11-23)
* ssh-tab — documented in documentation/user-documentation/advanced-agents/harness.md, help/ssh.md, help/hosts.md (removed 2026-11-23)
* harness — documented in documentation/user-documentation/advanced-agents/harness.md, help/harness.md (removed 2026-11-23)
* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-11-23)
* remote-server — documented in documentation/user-documentation/advanced-agents/remote-agents.md, help/hosts.md (removed 2026-11-23)
* file-list-stat — documented in help/file.md (removed 2026-11-23)
* file-exists — documented in help/file.md (removed 2026-11-23)
* conversations — documented in documentation/user-documentation/tab-types/conversations.md (removed 2026-11-23)
* clipboard-history — documented in documentation/user-documentation/command-bar/clipboard.md, help/clipboard.md, help/keys.md (removed 2026-11-23)
* application-commands — documented in documentation/user-documentation/advanced-agents/acp-agent.md, help/ask.md (removed 2026-11-23)
* acp-records — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md, documentation/user-documentation/advanced-agents/agent-command.md, help/subagent.md (removed 2026-11-23)
* editor-tab — documented in documentation/user-documentation/tab-types/editor-persona-query.md (removed 2026-11-23)
* hosts-tab — documented in help/hosts.md, help/commands.md (removed 2026-11-23)
* tab-completion — documented in documentation/user-documentation/command-bar/tab-completion.md, help/keys.md (removed 2026-11-23)
* acp — documented in help/tell.md, help/ask.md, help/roles.md, documentation/user-documentation/advanced-agents/acp-agent.md, documentation/user-documentation/tab-types/roles.md (removed 2026-11-23)
* agent-command — documented in documentation/user-documentation/advanced-agents/agent-command.md (removed 2026-11-23)
* web-search — documented in help/web.md (removed 2026-11-23)
* connections-tab — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md (removed 2026-11-23)
* roles — documented in documentation/user-documentation/tab-types/roles.md (removed 2026-11-23)
* monitoring — documented in documentation/user-documentation/automation/monitoring.md (removed 2026-11-23)
* connection — documented in documentation/user-documentation/command-bar/connections.md (removed 2026-11-23)
* sql-database — documented in documentation/user-documentation/tab-types/sql-browser.md, documentation/user-documentation/command-bar/database.md (removed 2026-11-23)
* database — already resolved by the sql-database fix in documentation/user-documentation/tab-types/sql-browser.md, documentation/user-documentation/command-bar/database.md (removed 2026-11-23)
* task-picker — documented in documentation/user-documentation/command-bar/tasks.md (removed 2026-11-19)
* pull-request-testing — documented in documentation/user-documentation/workflows/testing-a-pull-request.md (removed 2026-11-19)
* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-11-19)
* markdown-rendering — documented in documentation/user-documentation/advanced-agents/markdown-rendering.md (removed 2026-11-19)
* launcher — documented in documentation/user-documentation/tab-types/launcher.md (removed 2026-11-19)
* harness-recording — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/tab-types/recording-player.md (removed 2026-11-19)
* harness — documented in documentation/user-documentation/advanced-agents/harness.md, help/harness.md (removed 2026-11-19)
* connections-tab — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md (removed 2026-11-19)
* commands-tab — documented in documentation/user-documentation/tab-types/commands.md, help/commands.md (removed 2026-11-19)
* acp — documented in documentation/user-documentation/advanced-agents/acp-agent.md, help/ask.md, help/tell.md (removed 2026-11-19)
* editor-tab — documented in documentation/user-documentation/tab-types/editor.md, help/keys.md, help/newfile.md (removed 2026-11-19)
* sql-database — documented in documentation/user-documentation/tab-types/sql-browser.md (removed 2026-11-19)
* workspaced-agent — documented in documentation/user-documentation/advanced-agents/workspaced-agent.md, documentation/user-documentation/tab-types/notifications.md (removed 2026-11-17)
* web-search — documented in documentation/user-documentation/advanced-agents/acp-agent.md, help/web.md (removed 2026-11-17)
* video-tab — documented in documentation/user-documentation/tab-types/video-player.md, help/video.md (removed 2026-11-17)
* transcript — documented in documentation/user-documentation/getting-started/keyboard.md, documentation/user-documentation/command-bar/shell.md (removed 2026-11-17)
* tabs — documented in documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/getting-started/groups.md (removed 2026-11-17)
* tab-plugins — documented in documentation/user-documentation/command-bar/plugins.md (removed 2026-11-17)
* tab-completion — documented in documentation/user-documentation/command-bar/tab-completion.md (removed 2026-11-17)
* state-directory — documented in documentation/user-documentation/tab-types/sessions.md, help/sessions.md (removed 2026-11-17)
* sql-database — documented in documentation/user-documentation/tab-types/sql-browser.md (removed 2026-11-17)
* shell-tab — documented in documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/getting-started/tabs.md (removed 2026-11-17)
* sessions-tab — documented in documentation/user-documentation/tab-types/sessions.md (removed 2026-11-17)
* search-tab — documented in documentation/user-documentation/command-bar/project-search.md (removed 2026-11-17)
* root-path — documented in documentation/user-documentation/getting-started/tabs.md (removed 2026-11-17)
* roles — documented in documentation/user-documentation/tab-types/roles.md, help/roles.md (removed 2026-11-17)
* quit-confirmation — documented in documentation/user-documentation/command-bar/commands.md (removed 2026-11-17)
* pull-request-updating — documented in documentation/user-documentation/workflows/updating-a-pull-request.md (removed 2026-11-17)
* pull-request-testing — documented in documentation/user-documentation/workflows/testing-a-pull-request.md (removed 2026-11-17)
* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-11-17)
* profiles — documented in documentation/user-documentation/automation/profiles.md, help/profile.md (removed 2026-11-17)
* notifications — documented in documentation/user-documentation/tab-types/notifications.md (removed 2026-11-17)
* models-tab — documented in documentation/user-documentation/tab-types/models.md, help/models.md (removed 2026-11-17)
* launcher — documented in documentation/user-documentation/tab-types/launcher.md (removed 2026-11-17)
* diff-tab — documented in documentation/user-documentation/tab-types/diff-tab.md, documentation/user-documentation/tab-types/diff.md, help/diff.md (removed 2026-11-17)
* conversations — documented in documentation/user-documentation/tab-types/conversations.md, help/conversations.md (removed 2026-11-17)
* connections-tab — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md, help/connection.md (removed 2026-11-17)
* connection — documented in documentation/user-documentation/command-bar/connections.md (removed 2026-11-17)
* application-config — documented in documentation/user-documentation/getting-started/configuration.md (removed 2026-11-17)
* application-commands — documented in documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/tab-types/commands.md, help/commands.md, help/help.md (removed 2026-11-17)
* agent-questions — documented in documentation/user-documentation/advanced-agents/agent-questions.md (removed 2026-11-17)
* agent-command — documented in documentation/user-documentation/advanced-agents/agent-command.md (removed 2026-11-17)
* acp-records — documented in documentation/user-documentation/command-bar/connections.md, documentation/user-documentation/advanced-agents/agent-command.md, help/connections.md (removed 2026-11-17)
* acp — documented in documentation/user-documentation/advanced-agents/acp-agent.md, help/ask.md (removed 2026-11-17)
* workspaced-agent — documented in documentation/user-documentation/advanced-agents/workspaced-agent.md, documentation/user-documentation/advanced-agents/remote-agents.md, documentation/user-documentation/advanced-agents/tokens.md (removed 2026-10-30)
* websocket-rpc — documented in documentation/user-documentation/tab-types/file-navigator.md, documentation/user-documentation/command-bar/quick-open.md, documentation/user-documentation/command-bar/tab-completion.md, help/files.md (removed 2026-10-30)
* video-tab — documented in documentation/user-documentation/tab-types/video-player.md (removed 2026-10-30)
* task-picker — documented in documentation/user-documentation/command-bar/tasks.md (removed 2026-10-30)
* tabs — documented in documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/getting-started/agents.md, documentation/user-documentation/command-bar/shell.md (removed 2026-10-30)
* tab-plugins — documented in documentation/user-documentation/command-bar/plugins.md, documentation/user-documentation/command-bar/shell.md, help/commands.md, help/plugins.md (removed 2026-10-30)
* tab-navigator — documented in documentation/user-documentation/command-bar/tab-navigator.md, help/nav.md (removed 2026-10-30)
* tab-completion — documented in documentation/user-documentation/command-bar/tab-completion.md, documentation/user-documentation/getting-started/tabs.md, help/keys.md, help/files.md (removed 2026-10-30)
* state-directory — documented in documentation/user-documentation/automation/scheduling.md, documentation/user-documentation/advanced-agents/tokens.md, help/schedule.md, help/scripts.md, help/commands.md (removed 2026-10-30)
* ssh-tab — documented in documentation/user-documentation/advanced-agents/harness.md (removed 2026-10-30)
* sql-database — documented in documentation/user-documentation/tab-types/sql-browser.md, help/sql.md (removed 2026-10-29)
* sleep-and-resume — documented in documentation/user-documentation/getting-started/sleep-and-resume.md, documentation/user-documentation/tab-types/file-navigator.md, documentation/user-documentation/advanced-agents/remote-agents.md (removed 2026-10-29)
* sidebars — documented in documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/tab-types/file-navigator.md (removed 2026-10-29)
* shell-tab — documented in documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/getting-started/keyboard.md, documentation/user-documentation/tab-types/editor.md (removed 2026-10-29)
* shell — documented in documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/command-bar/connections.md (removed 2026-10-29)
* sessions-tab — documented in documentation/user-documentation/tab-types/sessions.md (removed 2026-10-29)
* send — documented in documentation/user-documentation/command-bar/send.md, documentation/user-documentation/getting-started/tabs.md, help/keys.md (removed 2026-10-29)
* shell — documented in documentation/user-documentation/command-bar/shell.md (removed 2026-10-14)
* acp — documented in documentation/user-documentation/advanced-agents/acp-agent.md, documentation/user-documentation/advanced-agents/markdown-rendering.md (removed 2026-10-29)
* agent-command — documented in documentation/user-documentation/advanced-agents/agent-command.md (removed 2026-10-29)
* agent-questions — documented in documentation/user-documentation/advanced-agents/agent-questions.md (removed 2026-10-29)
* agents — documented in documentation/user-documentation/getting-started/agents.md, documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/tab-types/notifications.md, documentation/user-documentation/advanced-agents/harness.md (removed 2026-10-29)
* application-commands — documented in documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/tab-types/editor.md, documentation/user-documentation/tab-types/notifications.md, documentation/user-documentation/automation/scheduling.md, help/commands.md, help/execute.md, help/help.md, help/layout.md, help/quit.md, help/rename.md, help/tab.md (removed 2026-10-29)
* application-config — documented in documentation/user-documentation/getting-started/configuration.md, documentation/user-documentation/command-bar/clipboard.md (removed 2026-10-29)
* application-state — documented in documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/automation/scheduling.md, documentation/user-documentation/advanced-agents/remote-agents.md, documentation/user-documentation/getting-started/startup.md (removed 2026-10-29)
* application-themes — documented in documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/getting-started/configuration.md (removed 2026-10-29)
* audio-tab — documented in documentation/user-documentation/tab-types/audio-player.md (removed 2026-10-29)
* browser — documented in documentation/user-documentation/command-bar/browser.md, help/browser.md (removed 2026-10-29)
* cli — documented in documentation/user-documentation/getting-started/startup.md, documentation/user-documentation/workflows/creating-a-new-project.md (removed 2026-10-29)
* clipboard-history — documented in documentation/user-documentation/command-bar/clipboard.md, documentation/user-documentation/getting-started/keyboard.md, documentation/user-documentation/getting-started/context-menus.md, help/clipboard.md, help/commands.md, help/keys.md (removed 2026-10-29)
* command-queue — documented in documentation/user-documentation/command-bar/queue.md, documentation/user-documentation/getting-started/keyboard.md, documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/automation/scheduling.md, help/queue.md (removed 2026-10-29)
* comments — documented in documentation/user-documentation/command-bar/commands.md (removed 2026-10-29)
* connection — documented in documentation/user-documentation/command-bar/connections.md, help/connection.md (removed 2026-10-29)
* context-menu — documented in documentation/user-documentation/getting-started/context-menus.md (removed 2026-10-29)
* conversations — documented in documentation/user-documentation/tab-types/conversations.md, documentation/user-documentation/command-bar/commands.md, help/conversation.md, help/conversations.md, help/commands.md (removed 2026-10-29)
* database — documented in documentation/user-documentation/tab-types/sql-browser.md, help/sql.md, help/db.md, help/commands.md (removed 2026-10-29)
* diff-tab — documented in documentation/user-documentation/tab-types/diff-tab.md, documentation/user-documentation/tab-types/diff.md, help/diff.md, help/commands.md (removed 2026-10-29)
* editor-plugins — documented in documentation/user-documentation/tab-types/editor.md (removed 2026-10-29)
* editor-tab — documented in documentation/user-documentation/tab-types/editor.md, documentation/user-documentation/tab-types/editor-persona-query.md, documentation/user-documentation/tab-types/editor-git-sync.md, help/edit.md, help/keys.md (removed 2026-10-29)
* embedded-web-page — documented in documentation/user-documentation/tab-types/web-pages.md, documentation/user-documentation/automation/monitoring.md (removed 2026-10-29)
* file-navigator-tab — documented in documentation/user-documentation/tab-types/file-navigator.md, documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/advanced-agents/remote-agents.md, help/files.md (removed 2026-10-29)
* harness — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/advanced-agents/workspaced-agent.md, documentation/user-documentation/advanced-agents/remote-agents.md (removed 2026-10-29)
* harness-recording — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/tab-types/recording-player.md, documentation/user-documentation/tab-types/notifications.md, documentation/user-documentation/automation/monitoring.md (removed 2026-10-29)
* history — documented in documentation/user-documentation/command-bar/history.md (removed 2026-10-29)
* image-tab — documented in documentation/user-documentation/tab-types/image-viewer.md (removed 2026-10-29)
* keyboard-navigation — documented in documentation/user-documentation/getting-started/keyboard.md, help/keys.md, documentation/user-documentation/command-bar/clipboard.md, documentation/user-documentation/command-bar/quick-open.md, documentation/user-documentation/command-bar/project-search.md (removed 2026-10-29)
* launcher — documented in documentation/user-documentation/tab-types/launcher.md, help/launcher.md, help/commands.md (removed 2026-10-29)
* markdown-rendering — documented in documentation/user-documentation/advanced-agents/markdown-rendering.md, documentation/user-documentation/automation/monitoring.md (removed 2026-10-29)
* markdown-tab — documented in documentation/user-documentation/tab-types/markdown-preview.md, documentation/user-documentation/getting-started/tabs.md (removed 2026-10-29)
* monitoring — documented in documentation/user-documentation/automation/monitoring.md, documentation/user-documentation/command-bar/connections.md, documentation/user-documentation/tab-types/editor.md, documentation/user-documentation/tab-types/web-pages.md (removed 2026-10-29)
* notifications — documented in documentation/user-documentation/tab-types/notifications.md (removed 2026-10-29)
* open — documented in documentation/user-documentation/tab-types/opening-files.md, help/open.md (removed 2026-10-29)
* pdf-tab — documented in documentation/user-documentation/tab-types/pdf-viewer.md, documentation/user-documentation/tab-types/opening-files.md, help/pdf.md, help/open.md (removed 2026-10-29)
* profiles — documented in documentation/user-documentation/automation/profiles.md, help/profile.md (removed 2026-10-29)
* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md, documentation/user-documentation/command-bar/tasks.md (removed 2026-10-29)
* pull-request-updating — documented in documentation/user-documentation/workflows/updating-a-pull-request.md, documentation/user-documentation/command-bar/tasks.md (removed 2026-10-29)
* pull-request-testing — documented in documentation/user-documentation/workflows/testing-a-pull-request.md, documentation/user-documentation/command-bar/tasks.md (removed 2026-10-29)
* quick-open — documented in documentation/user-documentation/command-bar/quick-open.md (removed 2026-10-29)
* quit-confirmation — documented in documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/getting-started/tabs.md, help/quit.md, help/close.md (removed 2026-10-29)
* remote-server — documented in documentation/user-documentation/advanced-agents/remote-agents.md, documentation/user-documentation/tab-types/sessions.md, documentation/user-documentation/advanced-agents/tokens.md, documentation/user-documentation/command-bar/shell.md (removed 2026-10-29)
* roles — documented in documentation/user-documentation/tab-types/roles.md, help/roles.md, help/commands.md (removed 2026-10-29)
* root-path — documented in documentation/user-documentation/getting-started/tabs.md, help/open.md, help/edit.md, help/files.md (removed 2026-10-29)
* sandbox — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/advanced-agents/workspacing.md (removed 2026-10-29)
* scheduling — documented in documentation/user-documentation/automation/scheduling.md, documentation/user-documentation/command-bar/commands.md, documentation/user-documentation/automation/profiles.md, help/schedule.md, help/scripts.md (removed 2026-10-29)
* scripts-tab — documented in documentation/user-documentation/tab-types/scripts.md, documentation/user-documentation/command-bar/commands.md, help/scripts.md (removed 2026-10-29)
* search-tab — documented in documentation/user-documentation/command-bar/project-search.md (removed 2026-10-29)
* transcript — documented in documentation/user-documentation/getting-started/tabs.md, documentation/user-documentation/getting-started/keyboard.md, documentation/user-documentation/advanced-agents/markdown-rendering.md, documentation/user-documentation/command-bar/history.md (removed 2026-10-30)
