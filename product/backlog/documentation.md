# documentation

<!-- Accepts Work Items. Format: ai/guidelines/backlog.md -->

## ready

* create a Text Editor page following the feature documentation format, deriving content from the 
Opening files and pages and Editor pages. Refer to these two pages as the more detail pages. Place the new page after the Tabs page.

* create an Agents page following the feature documentation format, deriving content from the Harness tab page, Workspacing, Workspaced tabs and Remote shells and harnesses pages. refer to these pages for the more details links at the end of the page. Place the new Agents page after the Tabs page. The focus of this feature page should be running agents in harness tabs, not ACP in shell tabs. 


* add a high level description of projects and workspaces at the top of the starting the app page.

* Tell contributors that the documentation site reads only the caption format the demo recorder writes.
Complexity: 1/10
In the "Videos" section of `documentation/developer-documentation/documentation.md`, say beside step 2 of adding a video that `<name>/captions.vtt` must be in the format `buildCaptions` writes: a `WEBVTT` header, then blocks of one `HH:MM:SS.mmm --> HH:MM:SS.mmm` line and one or more lines of text, separated by blank lines. Cue numbers, cue settings, notes and times without hours aren't read. In the section's last paragraph, add that such a block fails the docs build with an error naming the video, the address and the block's first line, beside the unknown name and missing captions already listed. `product/specs/docs-videos.md` has the exact message.


* Bring the shared memory and feature map pages in line with the simpler memory rules.
Complexity: 3/10
In `documentation/user-documentation/advanced-agents/agent-memory.md`, `documentation/user-documentation/advanced-agents/mcp-server.md`, and `documentation/user-documentation/advanced-agents/harness.md`, describe how the store works and remove the rules for when an agent searches it and what it records, because the MCP server no longer gives any. Say that the task or project guidelines set those rules. Keep the advice to check a note for `ask` and `tell` agents, whose primer still gives it. In `documentation/user-documentation/task-reference/create-a-feature-map.md`, remove the `Producer:`, `Plan:`, and `SHA:` lines, the map key, and the old report lines, add the `Memory: <reason>` line, and say that a run checks every note in the store, whoever wrote it: that its references resolve and that what it says is still true. The run corrects an outdated note when it can verify the correction and removes any other that fails. Say there and in `documentation/user-documentation/task-reference/build-a-complex-feature.md` that a complex build seeds memory before each part is built, that no agent gets memory before the first seeding or after a failed one, and that the build no longer adds a pull request note or checks where its memory rules came from. In `documentation/user-documentation/task-reference/build-a-feature.md`, say that the task reads memory and adds only traps. `product/specs/agent-guidance.md`, `product/specs/task-picker.md`, and `product/specs/mcp-server.md` have the current behavior.

## development

## deferred

## declined

## resolved

* agent-task-names — documented in documentation/user-documentation/advanced-agents/agent-command.md, documentation/user-documentation/advanced-agents/acp-agent.md, documentation/user-documentation/command-bar/connections.md (removed 2026-12-28)


* pull-request-review-task-path — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-12-28)


* roles — documented in documentation/user-documentation/tab-types/roles.md, documentation/user-documentation/advanced-agents/acp-agent.md (removed 2026-12-28)

* websocket-rpc — documented in documentation/user-documentation/getting-started/startup.md, documentation/user-documentation/getting-started/sleep-and-resume.md (removed 2026-12-15)

* transcript — documented in documentation/user-documentation/getting-started/keyboard.md (removed 2026-12-15)

* sql-database — documented in documentation/user-documentation/tab-types/sql-browser.md (removed 2026-12-15)

* shell — documented in documentation/user-documentation/command-bar/shell.md (removed 2026-12-15)

* script-runner — documented in documentation/user-documentation/command-bar/checking-your-changes.md (removed 2026-12-15)

* scheduling — documented in documentation/user-documentation/automation/scheduling.md, help/keys.md (removed 2026-12-15)

* quit-confirmation — documented in documentation/user-documentation/command-bar/commands.md, help/quit.md (removed 2026-12-15)

* pull-request-testing — documented in documentation/user-documentation/workflows/testing-a-pull-request.md (removed 2026-12-15)

* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-12-15)

* notifications — documented in documentation/user-documentation/tab-types/notifications.md, documentation/user-documentation/getting-started/configuration.md (removed 2026-12-15)

* monitoring — documented in documentation/user-documentation/automation/monitoring.md, help/monitor.md, help/unmonitor.md (removed 2026-12-15)

* models-tab — documented in documentation/user-documentation/tab-types/models.md, help/models.md (removed 2026-12-15)

* hosts-tab — documented in documentation/user-documentation/tab-types/hosts.md, help/hosts.md (removed 2026-12-15)

* history — documented in documentation/user-documentation/command-bar/history.md (removed 2026-12-15)

* file-navigator-tab — documented in documentation/user-documentation/tab-types/file-navigator.md (removed 2026-12-15)

* file-head-tail — documented in help/file.md (removed 2026-12-15)

* editor-tab — documented in documentation/user-documentation/tab-types/editor.md (removed 2026-12-15)

* editor-plugins — documented in documentation/user-documentation/tab-types/editor.md (removed 2026-12-15)

* connections-tab — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md (removed 2026-12-15)

* application-config — documented in documentation/user-documentation/getting-started/configuration.md (removed 2026-12-15)

* application-commands — documented in help/help.md, help/execute.md (removed 2026-12-15)

* agent-questions — documented in documentation/user-documentation/advanced-agents/agent-questions.md, help/keys.md (removed 2026-12-15)

* acp-records — documented in documentation/user-documentation/command-bar/connections.md, help/connections.md (removed 2026-12-15)

* acp — documented in documentation/user-documentation/advanced-agents/acp-agent.md, help/ask.md (removed 2026-12-15)

* workspaced-agent — documented in documentation/user-documentation/advanced-agents/tokens.md, documentation/user-documentation/advanced-agents/workspaced-agent.md (removed 2026-12-15)

* testing — documented in documentation/user-documentation/command-bar/checking-your-changes.md (removed 2026-12-15)

* task-picker — documented in documentation/user-documentation/command-bar/tasks.md (removed 2026-12-15)

* tabs — documented in documentation/user-documentation/getting-started/tabs.md, help/close.md, help/keys.md (removed 2026-12-15)

* tab-navigator — documented in documentation/user-documentation/command-bar/tab-navigator.md, help/nav.md (removed 2026-12-15)

* file-list-stat — documented in help/file.md (removed 2026-12-15)

* agent-memory — documented in documentation/user-documentation/advanced-agents/agent-memory.md, help/memory.md (removed 2026-12-15)

* activity-log — documented in documentation/user-documentation/getting-started/activity-log.md (removed 2026-12-15)

* web-fetch — documented in help/web.md, documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-15)

* tab-plugins — documented in documentation/user-documentation/command-bar/plugins.md, help/plugins.md (removed 2026-12-15)

* roles — documented in documentation/user-documentation/tab-types/roles.md, documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-15)

* remote-server — documented in documentation/user-documentation/command-bar/shell.md, documentation/user-documentation/advanced-agents/remote-agents.md, documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-15)

* pull-request-updating — documented in documentation/user-documentation/workflows/updating-a-pull-request.md (removed 2026-12-15)

* markdown-rendering — documented in documentation/user-documentation/advanced-agents/markdown-rendering.md (removed 2026-12-15)

* launcher — documented in documentation/user-documentation/tab-types/launcher.md (removed 2026-12-15)

* create — documented in help/create.md, help/commands.md, documentation/user-documentation/command-bar/commands.md (removed 2026-12-15)

* agent-guidance — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-12-15)

* sandbox — documented in documentation/user-documentation/advanced-agents/workspacing.md (removed 2026-12-15)

* harness — documented in documentation/user-documentation/advanced-agents/harness.md, documentation/user-documentation/advanced-agents/mcp-server.md (removed 2026-12-15)

* mcp-server — documented in documentation/user-documentation/advanced-agents/mcp-server.md, help/mcp.md (removed 2026-12-15)

* testing — documented in documentation/user-documentation/command-bar/checking-your-changes.md (removed 2026-12-10)

* task-picker — documented in documentation/user-documentation/command-bar/tasks.md (removed 2026-12-10)

* tab-plugins — documented in documentation/user-documentation/command-bar/plugins.md, help/plugins.md (removed 2026-12-10)

* sidebars — documented in documentation/user-documentation/getting-started/tabs.md (removed 2026-12-10)

* scheduling — documented in documentation/user-documentation/automation/scheduling.md, documentation/user-documentation/command-bar/commands.md, help/schedule.md, help/scripts.md (removed 2026-12-10)

* remote-server — documented in documentation/user-documentation/advanced-agents/mcp-server.md, documentation/user-documentation/advanced-agents/remote-agents.md, help/mcp.md (removed 2026-12-10)

* pull-request-review — documented in documentation/user-documentation/workflows/pull-request-review.md (removed 2026-12-10)

* monitoring — documented in documentation/user-documentation/automation/monitoring.md (removed 2026-12-10)

* models-tab — documented in documentation/user-documentation/tab-types/models.md, help/models.md (removed 2026-12-10)

* editor-tab — documented in documentation/user-documentation/tab-types/editor.md (removed 2026-12-10)

* agent-questions — documented in documentation/user-documentation/advanced-agents/mcp-server.md, help/mcp.md, help/question.md (removed 2026-12-10)

* scripts-tab — already resolved by the editor size limit fix in documentation/user-documentation/tab-types/scripts.md, documentation/user-documentation/tab-types/opening-files.md (removed 2026-12-10)

* open — documented in documentation/user-documentation/tab-types/opening-files.md, documentation/user-documentation/command-bar/quick-open.md, documentation/user-documentation/tab-types/scripts.md, help/edit.md (removed 2026-12-10)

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
