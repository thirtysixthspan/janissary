# documentation

## ready

## development

* activity-log (5/10) — 26 facts: 25 documented correctly, 0 missing, 1 wrong. `documentation/user-documentation/getting-started/activity-log.md` says the first write-failure line `activity log: write failed, not logging for the rest of this run:` appears in the terminal you launched from, but a normal `janus` launch detaches the server and redirects stdout/stderr to the per-run file under `.janissary/logs/server/`, so it lands in `.janissary/logs/server/latest.log` (as `getting-started/startup.md` says). Fix that sentence. Ground truth: `product/specs/activity-log.md`, `src/activity-log/logger.ts`, `bin/janus.mjs`, and `documentation/user-documentation/getting-started/startup.md`.

* agent-command (3/10) — 67 facts: 59 documented correctly, 8 missing, 0 wrong. `documentation/user-documentation/advanced-agents/agent-command.md` omits several behaviors. The sandbox boundary is undocumented: support files under each selected installed skill are readable by the confined ACP session while unselected skills and unrelated installation files stay denied (cross-reference `documentation/user-documentation/advanced-agents/workspacing.md`). The no-enabled-model case is absent: no run or record is created and automatic selection fails. The command-block section omits that a block's whole trimmed content is one command so arguments may span lines, that a leading `janissary ` prefix is tolerated and stripped, and that a correction retry does not consume a command step. It also omits the agent-run extraction rule: a recognized but ungranted command is refused individually while the rest of the batch runs, whereas a core session treats a block whose command no granted tool owns as a whole-reply mistake. Also missing: the remote readiness timeout error `Agent: remote agent readiness timed out.`; that cleanup may outlast the monitor's five-second plugin-handler budget without disabling the monitor; and that the caller's live connections-window row title follows the resolved task path while the durable record keeps the selector typed at launch. Ground truth: `product/specs/agent-command.md`, `src/agent/`, `src/acp/`, and `documentation/user-documentation/command-bar/connections.md`.

* agent-memory (3/10) — 30 facts: 23 documented correctly, 7 missing, 0 wrong. `documentation/user-documentation/advanced-agents/agent-memory.md` and `help/memory.md` omit: a context reset inside the harness keeps the store; `memory export` breaks rank ties by ascending record id; `memory list` orders equal creation times by store id descending; `memory open` leaves an existing but unreadable store file to the SQL browser to report; a damaged stored row is refused with a column-naming error such as `A stored record has malformed references.` and yields no partial export array; a close failure is written to stderr as `Memory store <store id> could not be closed: <reason>` without changing the action's answer; and listing leaves no `-wal`/`-shm` file behind. Add them to the run/store, export, list, and open sections of `agent-memory.md` and the list/open bullets of `help/memory.md`. Ground truth: `product/specs/agent-memory.md`, `src/memory/list.ts`, `src/memory/records.ts`, `src/memory/open.ts`, `src/memory/with-store.ts`, and `src/memory/store.ts`.

* agent-questions (3/10) — 64 facts: 55 documented correctly, 9 missing, 0 wrong. Undocumented: a batch question text or approve option may literally spell `--option`/`--description`/`--default`/`--max` without ending its segment; a blank `--description` value is rejected with the shared usage; the relay path returns `Invalid question batch.` for an ill-typed top-level batch field where the local MCP path gives `Input validation error:`; caller ids such as `__proto__` settle as exact keys; the panel refits to each batch step as soon as Next or Back shows it; a fitted panel is the smallest equal percentage of width and height holding content plus spacing with title and controls staying put; only Submit and Cancel are pinned below a choice form (the pick footer pins its actions); radio and checkbox groups are named by the question through a screen-reader-only legend; and later snapshots do not overwrite text still being entered, while saved progress for a non-pending batch or out-of-range step is ignored and acknowledged. Fix in `documentation/user-documentation/advanced-agents/agent-questions.md`, `help/question.md`, and `documentation/user-documentation/advanced-agents/mcp-server.md`. Ground truth: `product/specs/agent-questions.md`, `src/shared/question-single.ts`, `src/question-batch-command.ts`, `src/shared/question-choice.ts`, `src/mcp/question-tool.ts`, `src/questions.ts`, and `web/src/shared/questions/`.

* connection (5/10) — 36 facts: 31 documented correctly, 4 missing, 1 wrong. `help/commands.md`'s `connection list` and `connections list` rows promise "live connections and retained sessions", but the command prints only currently open connections, as `documentation/user-documentation/command-bar/connections.md` says and `src/connection/list.ts` shows; correct those rows. Missing from the lookup section of `connections.md` and `help/connections.md`: when several tabs hold the same live `<kind>:<id>`, lookup prefers the invoking tab's own row and otherwise the first match, and retained records still match by title or name when closed or owned by another tab. Also document that an editor tab's connections window cannot open browser, terminal, or SQLite rows (`web/src/editor/useEditorConnections.ts`), that a monitor snapshot tags its exchange into "sent to model" and "model response" blocks (`src/monitor/manager.ts`), and reconcile `connections.md`'s monitor-model ownership sentence with the later correct passage (`src/monitor/info.ts`). Ground truth: `product/specs/connection.md`, `src/plugins/connections/lookup.ts`, `src/connection/`, `web/src/editor/useEditorConnections.ts`, and `src/monitor/manager.ts`.

* database (3/10) — 17 facts: 14 documented correctly, 3 missing, 0 wrong. `documentation/user-documentation/command-bar/database.md` and `help/db.md` omit: `db sqlite query` unwraps one pair of matching outer single or double quotes around SQL (`src/database/parsing.ts`); the transcript table renders SQL `NULL` as an empty cell, indistinguishable from an empty string (`src/database/query.ts`); and create/delete failures report `Failed to create database "<name>": <message>` / `Failed to delete database "<name>": <message>` while only `Failed to open database` is documented for query (`src/database/index.ts`). Fix under Running queries in `database.md` and Notes in `help/db.md`. Ground truth: `product/specs/database.md`, `src/database/parsing.ts`, `src/database/query.ts`, `src/database/index.ts`, and `src/db.test.ts`.

* diff-tab (5/10) — 73 facts: 64 documented correctly, 8 missing, 1 wrong. Missing from `documentation/user-documentation/tab-types/diff-tab.md` and `diff.md`: both workspace buttons stay inert while their workspace is still landing (only the Sessions-row half is in `sessions.md`); every route acts for the tab it came from, so closing the tab that first ran `diff` does not stop another tab's diff or workspace buttons; a file entry's header scrolls with its content rather than staying pinned; changing directory or closing the tab cancels an obsolete read so its result cannot replace the view; the last-commit source compares the most recent commit with its first parent and a first commit reads as every file it added; comments, the view-cycle button, and the keyboard walk keep working in staged and last-commit views; the plus-minus control's pressed state and its tooltip naming the target layout; and expanded full-file context is forgotten on a directory change, not only on tab close. The wrong fact is the no-commits claim repeated in `diff-tab.md`, `diff.md`, and `help/diff.md`: they say the all-changes view shows every file as added, but `src/plugins/diff/change-set.ts`'s unborn reader lists index paths, skips any existing on disk, then adds only untracked files, so a staged file appears only in the staged view. Fix the pages; `product/specs/diff-tab.md` repeats the stale claim and is not edited by this task. Ground truth: `product/specs/diff-tab.md`, `src/plugins/diff/change-set.ts`, `src/plugins/diff/source-range.ts`, `src/plugins/diff/tab-state.ts`, and `web/src/plugins/diff/`.

* harness (3/10) — 51 facts: 46 documented correctly, 5 missing, 0 wrong. `documentation/user-documentation/advanced-agents/harness.md` names only the tab-switch, tab-strip, and copy chords in its input-model list, while `web/src/shared/terminal/window-chords.ts` also reserves Ctrl+A and Ctrl+G for the task picker and tab navigator, Cmd+Shift+[ / ] for tab switching, and the clipboard-history chord (link the global table in `documentation/user-documentation/getting-started/keyboard.md` rather than duplicating it). The "Copying text out of a harness" section omits the selection edge cases: CJK and emoji picked by terminal cell, a second Shift+drag replacing the frozen selection, a drag that never leaves its starting cell or crosses only blank screen, the harness's clipboard-read request being refused, bracketed paste, and `Cmd+I` running Chat about this without clearing the selection. The `harness capture` section omits the automatically retained capture per detected permission gate while detached, and `documentation/user-documentation/tab-types/sessions.md` documents MCP and Memory restore but not the restored harness's recorded auto-approve setting (older records restore disabled). The metadata-row chip tooltips `Model: <value>` and `Effort: <value>` are absent from the harness page and `getting-started/tabs.md`. Opening the New harness dialog writing no transcript line is a minor omission. Ground truth: `product/specs/harness.md`, `src/harness/`, `src/launch-name/`, `web/src/harness/`, and `web/src/shared/terminal/window-chords.ts`.

* history (7/10) — 34 facts: 31 documented correctly, 2 missing, 1 wrong. `documentation/user-documentation/command-bar/history.md` says the Ctrl+R/`hist` picker shows the tab's commands (up to 100), but `web/src/pickers/usePickerOverlays.ts` derives its rows through `getRecentHistory(..., 10)` in `web/src/pickers/recent-history.ts`, which keeps only the 10 most recent unique commands, so older entries and earlier repeats never appear. The page also never names the global history file at `~/.janissary/history.json` (`src/global-history.ts`) even though it tells users to repair it, and does not say the picker opens with the most recent row selected (`web/src/pickers/useHistPicker.ts`). Fix the picker sentence and document the 10-unique-row limit and dedupe rule, the initial selection, and the file path. Ground truth: `product/specs/history.md`, `web/src/pickers/recent-history.ts`, `web/src/pickers/usePickerOverlays.ts`, `web/src/pickers/useHistPicker.ts`, and `src/global-history.ts`.

* markdown-rendering (5/10) — 22 facts: 21 documented correctly, 0 missing, 1 wrong. `documentation/user-documentation/advanced-agents/markdown-rendering.md` promises a column reference like `src/app.ts:42:7` is a clickable file link, but `web/src/shared/transcript/file-link.ts` accepts only a single trailing `:line`, so `open-link.ts` rejects the href and never opens the editor; the plain-text path in `file-link-render.tsx` does open column references, and `src/commands/edit.ts` parses only one trailing line number. Correct the sentence to scope column references to plain-text output, or fix link detection and the edit parser together. Ground truth: `product/specs/markdown-rendering.md`, `web/src/shared/transcript/file-link.ts`, `web/src/shared/transcript/open-link.ts`, `web/src/shared/transcript/file-link-render.tsx`, and `src/commands/edit.ts`.

* mcp-server (5/10) — 53 facts: 40 documented correctly, 12 missing, 1 wrong. `documentation/user-documentation/advanced-agents/mcp-server.md` scopes the unknown-kind refusal to the relay path, but `src/mcp/question-tool.ts` and `src/mcp/tools.test.ts` show the local MCP path returns it too and `help/question.md` lists it unqualified. Missing: one server-wide bearer token shared by every harness and the local/remote MCP ports being reserved from the same pool as browser guards; the Claude-only `CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS=0` and `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT=0` launch variables; relay details (non-string `tab` resolves as the empty name and returns `No tab named "".`, non-string question on ask/approve returns `question must not be empty.`, a refused call claims no call id so a later valid call with the same id works, a question can be replayed while its harness tab is rebuilt, and cancellation still reaches questions accepted before the last eligible harness stopped); grace-window details (an intentional Detach follows the same 60-second rule, a call made mid-outage gets only the remaining time, a re-sent call reuses its existing question, and reconnecting ends the outage so the next loss starts a fresh window); two validator edge cases (missing/non-string question on choose/pick returns `Invalid choice question.`/`Invalid pick question.`, and ask/approve carrying `defaultOptions` or `max` returns `Invalid pick question.`); and the memory tool's instruction to follow a trusted task's explicit lookup order before the default store search. Fix `mcp-server.md` and the relevant `help/mcp.md`, `help/question.md`, `help/harness.md`, and `help/memory.md` pages. Ground truth: `product/specs/mcp-server.md`, `src/mcp/`, `src/remote/serve-mcp.ts`, `src/remote/mcp-relay.ts`, and `src/harness/scratch-dir.ts`.

* monitoring (3/10) — 56 facts: 49 documented correctly, 7 missing, 0 wrong. `documentation/user-documentation/automation/monitoring.md` omits seven user-visible facts: removing one target from an external monitor updates the metadata target list while leaving the context-size total unchanged (`src/monitor/stop.ts`); when two owners share a reporting tab the context snapshot belongs to the monitor feeding that tab (`src/monitor/context.ts`); inline monitors or monitors with other names never keep a reporting tab open, so stopping an inline monitor cannot close one (`src/monitor/stop.ts`); the harness screen feed is the de-ANSI'd `harness capture` text further compressed, so it can differ from what `harness capture` or `harness transcript` shows a human (`src/monitor/harness-feed.ts`); summaries are delivered the same way as suggestions, not only described for suggestions (`src/monitor/live-monitors.ts`, `src/monitor/reply-format.ts`); every shipped persona names the `ask` role (`src/personas.ts`); and a page tab whose content has not been captured yet contributes nothing until the first capture arrives (`src/monitor/page-feed.ts`). Edit the reporting-tab, what-a-monitor-sees, suggestions-and-summaries, persona-web-tools, and stopping-a-monitor sections. Ground truth: `product/specs/monitoring.md` and the monitor source files named above.

* notifications (5/10) — 60 facts: 56 documented correctly, 3 missing, 1 wrong. `documentation/user-documentation/tab-types/notifications.md` groups the launch-related lines, including `remote-refused`, as attributed to the tab where the command was typed, but `remote-refused` is attributed to the first tab still holding the remote connection (`src/remote/manager-reports.ts`), as `product/specs/notifications.md` says; correct that sentence. Missing: the record file deliberately omits the dot color (`src/notifications/record.ts`); a Models refresh notice is attributed to the open Models tab or to `models` when closed (`src/models/manager.ts`); and native banners and bell sounds are one-shot and not replayed after reconnect (`src/notifications/deliver.ts`, `web/src/notifications/useNativeNotifications.ts`). Add them to `notifications.md` and the related settings in `configuration.md` and `tab-types/models.md`. Ground truth: `product/specs/notifications.md`, `src/notifications/`, `src/remote/manager-reports.ts`, and `src/models/manager.ts`.

* open (5/10) — 36 facts: 32 documented correctly, 3 missing, 1 wrong. `documentation/user-documentation/tab-types/opening-files.md` says `open` only knows the extensions in its supported-formats table, but `.cast` is openable (`src/plugins/asciicast/manifest.ts`; documented in `documentation/user-documentation/tab-types/recording-player.md` and `documentation/user-documentation/advanced-agents/harness.md`), so the table is incomplete and the sentence inaccurate. Also undocumented: `open external <file>.cast` is refused with `A terminal recording has no external viewer.`, and the `video external`, `audio external`, and `pdf external` forms of the pinned plugin commands route through the normal open pipeline (only `help/image.md` documents an equivalent), plus the `:<line>` suffix being ignored by image, PDF, and SQL edit targets. Fix `opening-files.md` by adding a `.cast` row, correcting the exhaustive-table sentence, noting the external refusal, covering the external forms and the ignored line suffix, and keep `help/open.md` and the `open` row in `help/commands.md` consistent. Ground truth: `product/specs/open.md` (itself stale about the opener set), `src/plugins/asciicast/`, `src/open/file-command.ts`, and `src/open/file-manager.ts`.

* pull-request-review (4/10) — 31 facts: 26 documented correctly, 5 missing, 0 wrong. `documentation/user-documentation/workflows/pull-request-review.md` omits: subplans have an initial rating target (the spec says 1-4) and a missed target blocks decomposition without another split, while a final rating of 7/10 or higher blocks implementation with plans preserved even though lower final ratings are accepted; a feature plan names only the specs and help pages it touches and records a user-documentation gap as a separate follow-up feature rather than a plan requirement; the review report names its scope and gives the promise-item count only in aggregate scope; and a feature build's delegated repair cycle overrides the standalone 7/10 repair cutoff without changing the standalone rule. Add them to the staging, documentation, review-coverage, and finding-repair or feature-build sections. Ground truth: `product/specs/pull-request-review.md`, `ai/tasks/feature/build-a-feature.md`, `ai/tasks/feature/build-a-complex-feature.md`, `ai/tasks/planning/decompose-plan.md`, `ai/tasks/feature/review-pull-request.md`, `ai/tasks/feature/work-pull-request-issue.md`, and `product/specs/task-picker.md`.

* roles (5/10) — 67 facts: 58 documented correctly, 8 missing, 1 wrong. `documentation/user-documentation/tab-types/roles.md`'s hand-editing section says the tab drops "three kinds of damage" and then lists four, while `src/plugins/roles/roles-file.ts` drops exactly those four (bad role shape, bad commands list, bad entry, empty or duplicate trimmed name); the count should read four. Missing: `roles list` output is one object with a top-level `roles` array (needed by scripts; `src/commands/roles.ts`); the tab re-reads the catalog on open or focus, after each edit, and on catalog or Commands changes; the Add command picker's Add is disabled until a command is chosen and its Cancel control is unmentioned (`web/src/plugins/roles/CommandPicker.tsx`); a command changed by another client clears a stale selection or closes the picker; the drag section omits the card outline during a compatible drag and the absence of catalog drag targets (`web/src/plugins/roles/roles-dnd.ts`); and the add-role control closes as soon as the role exists. Fix `roles.md` and, where a command summary fits, `help/roles.md`. Ground truth: `product/specs/roles.md`, `src/commands/roles.ts`, `src/plugins/roles/roles-file.ts`, `src/plugins/roles/default-roles.ts`, and `web/src/plugins/roles/`.

* scheduling (5/10) — 114 facts: 87 documented correctly, 26 missing, 1 wrong. `documentation/user-documentation/automation/scheduling.md` says every `schedule list|cancel|clear in <tab>` reply ends with ` in <tab>`, but `schedule list in <tab>` prints plain rows because `src/commands/schedule.ts` returns the formatted list before applying the suffix. Missing system-schedule replies: `Scheduled <name> system: <spec> (script <runscript>).`, `Cancelled <name> in system.`, and `No scheduled command "<name>" in system.` in `scheduling.md` and `help/schedule.md`. Also undocumented: grammar keywords are case-insensitive while schedule/script names keep spelling; a stored entry named `pause`/`resume` still loads, fires, and cancels; same-named system schedules fire independently by key; system commands need no eligible tab; harness and terminal-backed plugin timers receive text directly and are unaffected by command settings; auto-resume appends beside user timers and replaces by id; a pause cannot change the next run if preparation finishes after resume; the late-duration format; several overdue entries each notifying once; entries on an ended session not firing; and, if missed-run recovery's save fails, due entries remain in memory but do not fire that startup. Schedule-window and schedules-tab omissions: a newly non-empty window auto-shows; an inactive harness tab never auto-shows and stays hidden even pinned; only a shell window accepts pointer events; the window stacks below connections; bare `schedules` undocks; an empty docked tab can still be cycled; empty sections are hidden; column sizing, wrapping, and ellipsis with full-command hover; and same-named system and tab rows stay separate with system rows never entering the per-tab window. Also: recurring harness-spawning schedules are out of scope, the dialog never targets `in system`, and a vanished remembered runscript clears to blank. Extend `scheduling.md`, `help/schedule.md`, and `help/schedules.md`. Ground truth: `product/specs/scheduling.md`, `src/commands/schedule.ts`, `src/schedule/manager.ts`, `src/schedule/index.ts`, `src/schedule/system/manager.ts`, `src/schedule/system/mutations.ts`, `src/schedule/views.ts`, `src/schedule/display.ts`, `web/src/shared/status-windows/`, and `web/src/plugins/schedules/`.

* subagent (5/10) — 18 facts: 16 documented correctly, 1 missing, 1 wrong. `documentation/user-documentation/advanced-agents/remote-agents.md` says a remote subagent run's clone stays on the host until the remote process shuts down, but the app releases it after a clean execution and retains it only after a cleanup warning or failed close (`product/specs/subagent.md`, `src/subagent/remote-workspace.ts`, covered by `src/subagent/remote.integration.test.ts`); correct that sentence. Also, `help/subagent.md` documents final-result extraction but not that `<final_result>` tags are matched case-insensitively (`src/subagent/final-result.ts`). Ground truth: `product/specs/subagent.md`, `help/subagent.md`, `documentation/user-documentation/advanced-agents/remote-agents.md`, and `src/subagent/`.

* tabs (3/10) — 89 facts: 74 documented correctly, 15 missing, 0 wrong. `documentation/user-documentation/getting-started/tabs.md` should add: a new tab's dot comes from a 15-colour cycling palette (the launch tab takes the first); the busy dot blinks 600 ms on and off; the reporting strip truncates every row with the inactive `tabNameMaxLength` limit; `tab color` can recolour a monitor reporting tab; the rename field starts at its content width and grows, and a quick double-click on a previously inactive tab selects without opening the editor; a remote tab attached while a browser already runs keeps a plain browser flag until the next start; a remote reconnect does not change the MCP flag; the Memory button focuses on one click and opens on double-click/Enter/Space/assistive activation; and a tab joining a clone already in flight keeps the provisioning spinner until it lands even if the starter tab closed. Add a hidden-tab paragraph: hidden tabs are excluded from the navigator and navigation cycling (and `next`/Shift-arrow), the active index is -1 when no center tab is selectable, and a user close of a managed system tab preserves order, label/alias, runtime, served-file references, PTY, and timers with repeated closes doing nothing. The split section should state the single vacated-pane selection rule (visible selection, else most recently focused eligible, else first eligible, never a notification), the close section should note that a window-originated close names the exact tab label, and the view-tab paragraph should note that a tab naming a view kind without its content skips the body and leaves controls inert without taking down the tab or strip. Ground truth: `product/specs/tabs.md`, `src/tab/colors.ts`, `src/tab/dwell.ts`, `src/tab/placement.ts`, `web/src/theme.css`, `web/src/CenterActionArea.tsx`, `web/src/ReportingSection.tsx`, `web/src/harness/HarnessTabMeta.tsx`, `web/src/plugins/shell/ShellTabMeta.tsx`; command-level additions belong in `help/tab.md`.

* testing (8/10) — 24 facts: 3 documented correctly, 21 missing, 0 wrong. `documentation/user-documentation/command-bar/tasks.md` names `check-diff` and the quiet flags but never describes them. Undocumented: `check-diff`'s selection by changed path; the clean-tree and no-applicable-check lines; the start line; the concurrent default and `--seq` fail-fast mode with `skipped`; the failure block with its 200-line cap and `(no output)`; the summary shape, status-line variants (pass/fail/signal/startup failure), and 0/1 exit codes; the `--base <ref>` scope with its displays, diagnostics, and exits; `lint-files --base`; `check:diff --quiet`'s per-check status lines with log paths, 1/130 exit codes, and log open/write failure lines; the `:quiet` npm aliases and their minimal Vitest reporter; standalone quiet output and Ctrl+C behavior; `lint-files --quiet` versus `--eslint-quiet`; and `lint:quiet`/`lint:diff:quiet`. `pr-check-gate --quiet`'s start line, `total: Nms`, attempt-every-check behavior, and exit 1 are missing even though its per-check status lines and retained log are described. Fix in the `$janissary` section of `tasks.md` or a dedicated linked page. Ground truth: `product/specs/testing.md`, `scripts/check-diff.mjs`, `scripts/diff-checks.mjs`, `scripts/check-process.mjs`, `scripts/quiet-npm.mjs`, `scripts/lint-files.mjs`, `scripts/pr-check-gate.sh`, `scripts/pr-rebase.sh`, `scripts/base-ref.mjs`, and `scripts/changed-files.mjs`.

* workspaced-agent (5/10) — 68 facts: 63 documented correctly, 4 missing, 1 wrong. `documentation/user-documentation/getting-started/tabs.md` says a workspace error stays on the tab until the user closes it, but a failed harness workspace tab shows the error and closes itself after a short delay (`src/harness/manager.test.ts`, `src/plugins/launch-tab.ts`, `product/specs/workspaced-agent.md`); correct it in `tabs.md` or the harness provisioning section. Missing: `~/.claude.json` trust updates are written atomically so an interrupted write cannot leave a partial document (`src/workspace/index.ts`); an expired saved Codex access token is kept so OpenCode can refresh it and malformed JWTs are ignored (`src/project/opencode-oauth.ts`); the private OAuth copy is owner-only, refuses symlinked destinations, and is the OpenCode data location even when isolation is off (`src/sandbox/opencode-data.ts`, `src/sandbox/environment.ts`); and an incomplete OAuth copy is never published while an unsafe destination is refused without writing through it. Add these to `documentation/user-documentation/advanced-agents/tokens.md` and `workspacing.md`. Ground truth: `product/specs/workspaced-agent.md`.

## deferred

## declined

## resolved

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
