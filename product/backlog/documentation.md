# documentation

## ready

* mcp-server (8/10) — 10 correct, 8 missing, and 1 wrong of 19 facts: the user doc's `mcp` running-output example omits `roles://catalog, roles://catalog/{role}` (wrong, core example), and missing facts include the scoped-only `open`/`edit` tools with `Opened <name> in Janissary.`, the edit `line` bound `Number.MAX_SAFE_INTEGER`, the whole `harness` tool contract (nine actions, `timeoutMs` at most 24 hours, `waitMs` 0 to 30,000, refusal codes `invalid_request`/`run_not_found`/`request_conflict`/`invalid_state`), detailed resource rules, catalog subscriptions, and remote relay where `harness` is answered on the remote host rather than relayed. Fix in `documentation/user-documentation/advanced-agents/mcp-server.md` with supporting detail in `help/mcp.md`, evidenced by `product/specs/mcp-server.md`, `src/commands/mcp.ts`, `src/mcp/tools.ts`, `src/mcp/catalog-resource.ts`, `src/mcp/roles-resource.ts`, `src/mcp/manager.ts`, and `src/remote/serve-delegation.ts` against the current `documentation/user-documentation/advanced-agents/mcp-server.md` and `help/mcp.md`.

* harness (6/10) — 13 correct, 2 missing, and 1 wrong of 16 facts: docs claim subagent transcript lines carry `[subagent]`, but shipped opencode uses `[subagent <id>]` and claude uses `[<agentType>: <description>]` or unlabeled (wrong). Missing are the delegated MCP run contract (receipt-first launch, `<harness>-<last-12-hex>` child label, statuses `waiting_for_input`/`waiting_for_usage_limit`/`timed_out`, 24-hour deadline, 30-second maximum result wait, `events: false`, refusal codes) and that only `bash`/`zsh` launch shells get `-i` while other shells receive the command alone. Fix in `documentation/user-documentation/advanced-agents/harness.md` and `documentation/user-documentation/advanced-agents/mcp-server.md`, evidenced by `product/specs/harness.md`, `src/harness/transcript/render.ts`, `src/mcp/handler.ts`, and `src/shell/startup.ts`.

* sandbox (6/10) — 16 correct, 1 missing, and 1 wrong of 18 facts: `documentation/user-documentation/advanced-agents/workspacing.md` groups `~/.claude/settings.json` under read-only home files, but the shipped profile prefix-allows its atomic-rename writes (wrong). Missing are that `sysctl-read` is allowed and sandboxed processes can read the macOS preferences service's shared-memory cache (`cfprefs`) so Bun/Codex startup does not trap. Fix in `documentation/user-documentation/advanced-agents/workspacing.md`, evidenced by `product/specs/sandbox.md`, `src/sandbox/paths.ts`, and `src/sandbox/profile.ts`.

* agent-guidance (5/10) — 14 correct, 6 missing, and 0 wrong of 20 facts: missing are the orchestrator seeding the feature map itself in the prepared workspace rather than through a delegate, strict evidence rules (one full commit ID in the checkout's object format, exact in-repository files resolving the cited symbol or section, spaces/punctuation verified as written), builder verification of `feature-map identity pull-request opened-pr` against GitHub using the confirmed PR URL, the no-`SHA:` record using the plan immediately before the move, standalone retry of the same commit with adjusted transport settings, and deferred citations to a completed plan despite edits during the work. Fix in the feature-map section of `documentation/user-documentation/workflows/pull-request-review.md`, evidenced by `product/specs/agent-guidance.md`, `src/mcp/tools.ts`, `src/memory/command.ts`, `ai/tasks/feature/build-a-feature.md`, `ai/tasks/feature/build-a-complex-feature.md`, and `ai/tasks/feature/create-a-feature-map.md`.

* create (5/10) — 8 correct, 3 missing, and 0 wrong of 11 facts: `create script <name>` behavior is documented topically, but bare `help` has no create row and `help create` has no page, keyword case handling (`CREATE script deploy` works, `created` does not match, name stays lowercase-validated) is unstated, and the unsafe-path trigger for `Could not create runscript "<name>".` (symlinked or non-directory `.janissary`/`scripts`, symlinked or non-regular target) is unstated. Fix by adding `help/create.md` and an alphabetical `create script <name>` row in `help/commands.md`, evidenced by `src/commands/create.ts`, `src/schedule/system/runscript-files.ts`, `src/schedule/system/runscript.ts`, and `src/commands/create.test.ts`, with no dedicated spec at `product/specs/create.md` (relevant coverage in `product/specs/scheduling.md` and `product/specs/scripts-tab.md`) and current topical coverage in `documentation/user-documentation/command-bar/commands.md`.

* launcher (5/10) — 16 correct, 0 missing, and 1 wrong of 17 facts: the doc names a gear button **Configure**, but the shipped tooltip and accessible name is "Open launcher.json" (behavior otherwise correct). Fix in `documentation/user-documentation/tab-types/launcher.md`, evidenced by `product/specs/launcher.md` (whose "Configure" name is also stale), `web/src/plugins/launcher/LauncherTab.tsx`, and `src/plugins/launcher/configure.ts`.

* markdown-rendering (5/10) — 12 correct, 1 missing, and 1 wrong of 14 facts: docs say literal `Usage:` placeholder treatment triggers only when the first non-whitespace content is a `Usage:` line, but shipped replies with a prefix such as `Unknown option "--bogus". Usage: shell [name] ...` also keep placeholders literal (wrong), and docs state only `ask` prompts get the GitHub-flavored-Markdown primer while shipped `tell` prompts get it too (missing). Fix in `documentation/user-documentation/advanced-agents/markdown-rendering.md`, evidenced by `product/specs/markdown-rendering.md`, `src/acp/drive-loop.ts`, `web/src/shared/transcript/markdown.ts`, and `web/src/shared/transcript/markdown.test.ts`.

* pull-request-updating (5/10) — 12 correct, 4 missing, and 0 wrong of 16 facts: missing are that the update installs the branch's dependencies behind the supply-chain audit while preparing the workspace and nothing else uses them, that plan-first PRs open without screenshot work and without the check gate while ordinary code PRs use the feature PR task with the full four-section body, that a feature-workflow delegate keeps merge/screenshot handoffs in the update's own tree, and the explicit screenshot clauses that it never touches the human's live session and announces the handoff and its result. Fix in `documentation/user-documentation/workflows/updating-a-pull-request.md`, evidenced by `product/specs/pull-request-updating.md`, `ai/tasks/feature/update-pull-request.md`, `ai/tasks/workspace/open-plan-pull-request.md`, `ai/tasks/feature/screen-shot-feature.md`, and `ai/guidelines/harness-delegation.md` (the spec's "title is never changed" sentence is stale against the shipped refresh-when-stale behavior).

* remote-server (5/10) — 17 correct, 1 missing, and 1 wrong of 19 facts: docs state unconditionally that an early remote zsh exit posts `Failed to start "<name>" on <host>: zsh exited before its first prompt.`, but the shipped hook reports it only if a browser is attached before the first prompt (wrong). Missing is delegated remote model-catalog forwarding: the far side serves and admits delegated launches against a copy of the local effective catalog, refreshed on ready/local changes, with a changed-catalog send posting `Model catalog sent to <host>.` Fix in `documentation/user-documentation/command-bar/shell.md`, `documentation/user-documentation/advanced-agents/remote-agents.md`, and `documentation/user-documentation/advanced-agents/mcp-server.md`, evidenced by `product/specs/remote-server.md`, `web/src/plugins/shell/useShellTabTerminal.ts`, and `src/remote/catalog-push.ts`.

* roles (5/10) — 17 correct, 2 missing, and 1 wrong of 20 facts: the documented `mcp` resources example omits `roles://catalog, roles://catalog/{role}` (wrong; `help/mcp.md` lists them correctly), and missing are the exact `roles list` inner shape `models:[{harness,model,effort?}]` and the per-role MCP rule that the segment is percent-decoded and matched only against file-in-effect names, so a built-in absent from that file does not match there. Fix in `documentation/user-documentation/advanced-agents/mcp-server.md` and `documentation/user-documentation/tab-types/roles.md`, evidenced by `product/specs/roles.md`, `src/mcp/roles-resource.ts`, `src/commands/roles.ts`, and `src/commands/mcp.ts`.

* tab-plugins (5/10) — 17 correct, 1 missing, and 1 wrong of 19 facts: the limits paragraph groups the 256 outstanding queue receipts cap and the zsh-hook nonce error as plugin-disabling failures, but shipped code throws non-fatal rejections for both (queue unchanged, no terminal started, plugin stays enabled) (wrong). Missing is that a plugin command matches its first token case-insensitively on a word boundary. Fix in `documentation/user-documentation/command-bar/plugins.md` mirrored in `help/plugins.md`, evidenced by `product/specs/tab-plugins.md`, `src/plugins/invoke.ts`, `src/plugins/command-adapter.ts`, `src/command-queue/receipts.ts`, and `src/tab/plugin-terminals.ts`.

* web-fetch (5/10) — 13 correct, 2 missing, and 1 wrong of 16 facts: the MCP doc says an unknown fetch `provider` is refused with the same line a typed search prints, but shipped fetch returns `Web fetch: unknown provider "<name>" (available: auto, tavily, tinyfish, local).` (wrong). Missing are TinyFish being asked never to serve a cached copy and `auto` with every eligible provider disabled printing their stored lines. Fix in `help/web.md` and the unknown-provider sentence in `documentation/user-documentation/advanced-agents/mcp-server.md`, evidenced by `product/specs/web-fetch.md`, `src/web/providers/tinyfish.ts`, `src/web/providers/fetch-resolution.ts`, and `src/mcp/web-tool.ts`.

* activity-log (4/10) — 15 correct, 1 missing, and 0 wrong of 16 facts: the page does not state that captured shell executions such as `!git status` from a tab command bar (and shell tool steps that append transcript entries) are logged, while interactive terminal sessions are not. Fix in `documentation/user-documentation/getting-started/activity-log.md`, evidenced by `product/specs/activity-log.md`, `src/commands/shell.ts`, `src/shell/manager.ts`, and `src/activity-log/logger.ts`.

* agent-memory (4/10) — 17 correct, 2 missing, and 0 wrong of 19 facts: missing are owner-only store permissions ("The directory and the store files are readable by their owner only", tightened on open unless symlink/other-owner/unchangedable) and minus-runs reading as `NOT` (`alpha --"beta"`, `alpha --("beta" OR "gamma")`) plus `"a"*b` reading text after `"phrase"*` as a separate word. Fix in `documentation/user-documentation/advanced-agents/agent-memory.md` mirrored briefly in `help/memory.md`, evidenced by `product/specs/agent-memory.md`, `src/memory/store.ts`, `src/memory/query.ts`, and `src/memory/query-tokens.ts`.

* file-list-stat (4/10) — 11 correct, 3 missing, and 0 wrong of 14 facts: missing for `file list` are directories-first then case-insensitive alphabetical listing order (symlinks sort with files), omission of `.svn`, `.hg`, `.DS_Store`, and `Thumbs.db`, and an unreadable directory answering `forbidden`. Fix in `help/file.md`, evidenced by `product/specs/file-list-stat.md`, `src/file-list/list-core.ts`, `src/file-list/command.ts`, `src/file-stat/command.ts`, and `src/file-row.ts`.

* tab-navigator (4/10) — 13 correct, 2 missing, and 0 wrong of 15 facts: missing are that the navigator includes a nested descendant with no main-strip entry of its own, and selecting a nested tab shows it in its root's pane. Fix in `documentation/user-documentation/command-bar/tab-navigator.md` and optionally `help/nav.md`, evidenced by `product/specs/tab-navigator.md` and `web/src/pickers/tab-nav-match.ts`.

* tabs (4/10) — 18 correct, 2 missing, and 0 wrong of 20 facts: missing are nested slot labelling and close semantics (slot labelled by the displayed nested member; its close control closes the member it currently labels; nested-strip child drags are sibling-only and each child close closes that child's branch without opening it) and closing a harness tab with descendants closes the whole subtree, after which the pane shows the nearest surviving ancestor while cancelling the last-root quit leaves the branch open. Fix in `documentation/user-documentation/getting-started/tabs.md` and `help/close.md` (with drag coverage alongside nested-strip keys in `help/keys.md`), evidenced by `product/specs/tabs.md`, `src/tab/operations.ts`, and `web/src/harness/NestedHarnessStrip.tsx`.

* task-picker (4/10) — 15 correct, 3 missing, and 0 wrong of 18 facts: the shipped `research-a-product-question` task has zero coverage — missing are its invocation and blank-run selection from `product/backlog/research.md` with the exact `No ready research questions in product/backlog/research.md. Pass a question or add one under ready.` message, its report contract under `product/research/` with `Research report: <path>` output and `-2` collision suffixes, and its credential/symlink/git-ignore/guarded-publication gates. Fix with a new subsection in `documentation/user-documentation/command-bar/tasks.md`, evidenced by `product/specs/task-picker.md` and `ai/tasks/research-a-product-question.md`.

* testing (4/10) — 10 correct, 3 missing, and 0 wrong of 13 facts: missing are type tests (`*.test-d.ts` files compiled by typecheck but not run by Vitest, counted by coverage, or emitted by the production build), PR CI's five jobs (`typescript`, `lint`, `tests`, `build`, `agent-lint`) with `scripts/ci-workflow.test.mjs` failing if any job or command goes missing, and agent-lint scope (its lint ignores generated build output and root lint skips the package). Fix in `documentation/user-documentation/command-bar/checking-your-changes.md`, evidenced by `product/specs/testing.md`, `.github/workflows/ci.yml`, `scripts/ci-workflow.test.mjs`, `tsconfig.type-tests.json`, `package.json`, `eslint.config.mjs`, and `agent-lint/eslint.config.mjs`.

* workspaced-agent (4/10) — 17 correct, 2 missing, and 0 wrong of 19 facts: missing are the variable name `OPENCODE_API_KEY` for the injected `opencode-token` (appears nowhere in docs/help) and that the replaced `~/.claude.json` trust file is owner-only. Fix in `documentation/user-documentation/advanced-agents/tokens.md` and `documentation/user-documentation/advanced-agents/workspaced-agent.md`, evidenced by `product/specs/workspaced-agent.md`, `src/project/tokens.ts`, and `src/workspace/index.ts`.

* acp (3/10) — 14 correct, 2 missing, and 0 wrong of 16 facts: missing are that `opencode` runs `opencode --standalone acp` giving every ACP session its own private server even when `OPENCODE_*` routing/port variables are present, and the ask primer line "Gather all the input you need from your commands before providing a final response. The final response must answer the question in the user prompt." included only when commands are available. Fix in `documentation/user-documentation/advanced-agents/acp-agent.md` with a cross-reference from `help/ask.md`, evidenced by `product/specs/acp.md`, `src/acp/launch.ts`, and `src/acp/drive-loop.ts`.

* acp-records (3/10) — 16 correct, 2 missing, and 0 wrong of 18 facts: missing are that settlement seeds replies from the final answer when none was captured, and that JSON timestamps are finite nonnegative epoch milliseconds (replies themselves are untimestamped strings). Fix in the record-JSON description in `documentation/user-documentation/command-bar/connections.md`, optionally mirrored in `help/connections.md`, evidenced by `product/specs/acp-records.md`, `src/acp-records/manager.ts`, and `src/acp-records/model.ts`.

* agent-questions (3/10) — 12 correct, 2 missing, and 0 wrong of 14 facts: missing are the standalone pick pinned footer placement (**Select all**/**Clear all** at left on the same row as **Submit**/**Cancel** at right) and that after a focused nested-strip close, focus returns to the pending panel's Cancel button for the current displayed tab (secondary split-pane returns to its terminal). Fix in `documentation/user-documentation/advanced-agents/agent-questions.md` and the nested-strip section of `help/keys.md`, evidenced by `product/specs/agent-questions.md` and `web/src/shared/questions/PickQuestionForm.tsx`.

* application-commands (3/10) — 17 correct, 2 missing, and 0 wrong of 19 scored facts (the spec's stale `ai/*.md` tasks source was excluded; docs already state recursive `ai/tasks/*.md` correctly): missing are help-serving constraints beginning "Symbolic links are never served or published" with uncached reads and traversal blocking, and the execute edge that a failed shell start adds no rows (manual rows have no schedule provenance). Fix in `help/help.md` and `help/execute.md`, evidenced by `product/specs/application-commands.md`, `src/help-pages.ts`, `src/help-page-files.ts`, and `src/commands/execute.ts`.

* application-config (3/10) — 17 correct, 2 missing, and 0 wrong of 19 facts: missing are the launch-sweep suffix restriction (`.txt` for transcripts and captures, `.cast` for recordings, `.json` for activity logs, `.log` for server logs, with captures and shell transcripts not stated `.txt`-only) and that unknown event names and non-object entries in `notifications.json` events are dropped. Fix in `documentation/user-documentation/getting-started/configuration.md`, evidenced by `product/specs/application-config.md`, `src/launch-sweeps.ts`, `src/notifications/config.ts`, and `src/config.ts`.

* connections-tab (3/10) — 15 correct, 3 missing, and 0 wrong of 18 facts: missing are that "The heading row appears only when the list has rows.", the row tooltip composition (Name, then record title, then kind; a live row has no record-title line), and that a reader's preamble/query expand-or-collapse choice survives later streamed updates. Fix in `documentation/user-documentation/command-bar/connections.md`, optionally mirrored in `help/connections.md`, evidenced by `product/specs/connections-tab.md` and `web/src/plugins/connections/ConnectionList.tsx`.

* editor-plugins (3/10) — 14 correct, 2 missing, and 0 wrong of 16 facts: missing are that a plugin's implementation is fetched the first time one of its chords is pressed and reused afterwards (a session that never presses a plugin chord never downloads it), and the load/handler deadline implemented as 1000 ms with reason `handler timed out after 1000 ms`. Fix in the editor-plugin paragraph of `documentation/user-documentation/tab-types/editor.md` (with a keys-help note if brevity allows), evidenced by `product/specs/editor-plugins.md`, `web/src/editor/plugins/host.ts`, `web/src/editor/plugins/registry.ts`, and `src/plugins/guard.ts`.

* editor-tab (3/10) — 15 correct, 3 missing, and 0 wrong of 18 facts: missing are caret geometry (accent-colored vertical line, 2 pixels wide, blinking hard on/off on a 1-second cycle, at the exact character column without shifting text), authorized first save creating the target and missing parents in one exclusive create (rival creator leaves nothing written plus the overwrite prompt; containment refusal creates no folder; other failure removes the partial file), and rename containment using a local boundary never the authorization root. Fix in `documentation/user-documentation/tab-types/editor.md`, evidenced by `product/specs/editor-tab.md`, `web/src/theme.css`, `src/editor/save.ts`, and `src/tab/rename-editor.ts`.

* file-head-tail (3/10) — 17 correct, 1 missing, and 0 wrong of 18 facts: missing are the remote-connection failure lines for `file head`/`file tail` (`Remote connection unavailable.`, `The remote connection ended.`, `The remote machine did not answer in time.`), stated in `help/file.md` only for neighbouring subcommands. Fix in the `file head`/`file tail` paragraph of `help/file.md`, evidenced by `product/specs/file-head-tail.md` and `src/file-head-tail/tab-head-tail.ts`.

* file-navigator-tab (3/10) — 18 correct, 2 missing, and 0 wrong of 20 facts: missing are the 60-second deadline on branch/status reads behind the header text and coloring (an overrun counts as undeterminable for that refresh) and the exact rename-failure format `Could not rename 1 of 1 items: <name>. <reason>.` Fix in `documentation/user-documentation/tab-types/file-navigator.md`, evidenced by `product/specs/file-navigator-tab.md`, `src/git/timeouts.ts`, and `src/file-navigator/operation-report.ts`.

* history (3/10) — 14 correct, 1 missing, and 0 wrong of 15 facts: missing is the shell-list exception that a repeat separated by another command is kept as both entries and the shell list has no 100-entry cap, while the history page states "up to 100" generically. Fix in `documentation/user-documentation/command-bar/history.md` or `documentation/user-documentation/command-bar/shell.md`, evidenced by `product/specs/history.md`, `web/src/plugins/shell/shell-history.ts`, and `web/src/plugins/shell/ShellTab.tsx`.

* hosts-tab (3/10) — 16 correct, 4 missing, and 0 wrong of 20 facts: missing are catalog protection tracking actual locations (a symlink or alternate spelling resolving to a catalog is refused like the direct path), export through a dangling symlink creating pointed-to parents `0700`/file `0600` while leaving the link, the enumerated read-error causes (`no such file`, `is a directory`, `permission denied`, `file is too large`, `could not be read`), and the export summary variant `No hosts to export; skipped <n>.` when every host is shadowed. Fix in `documentation/user-documentation/tab-types/hosts.md` mirrored in `help/hosts.md`, evidenced by `product/specs/hosts-tab.md`, `src/plugins/hosts/ssh-intents.ts`, `src/plugins/hosts/ssh-config-file.ts`, and `src/plugins/hosts/export-ssh.ts`.

* models-tab (3/10) — 19 correct, 1 missing, and 0 wrong of 20 facts: missing is that a binary found only on the caller's PATH is still used and an explicit path is left alone (help covers only interactive-shell PATH resolution with `node_modules/.bin` removed). Fix in the Refresh section of `documentation/user-documentation/tab-types/models.md` mirrored in `help/models.md`, evidenced by `product/specs/models-tab.md` and `src/shell/user-path.ts`.

* monitoring (3/10) — 17 correct, 1 missing, and 0 wrong of 18 facts: missing are the verbatim refusal texts `No tab named "<label>".`, `No group <n>.`, `A tab named "<name>" already exists; rename it or pick another monitor name.`, `Bad target "<word>" (expected a tab label or group:<n>).`, `No "<name>" monitor running from this tab.`, and `The <name> monitor is busy; try again in a moment.` Fix in `documentation/user-documentation/automation/monitoring.md` and tersely in `help/monitor.md` and `help/unmonitor.md`, evidenced by `product/specs/monitoring.md`, `src/monitor/targets.ts`, `src/monitor/parsing.ts`, and `src/monitor/manager.ts`.

* notifications (3/10) — 14 correct, 2 missing, and 0 wrong of 16 facts: missing are that `models-refresh` also reports `Model catalog sent to <host>.` once per distinct host when the local side sends a changed catalog to a ready remote session (never for new-session or catch-up sends), and that hand edits to `.janissary/notifications.json` or notification settings in `.janissary/config.json` take effect on the next run. Fix in `documentation/user-documentation/tab-types/notifications.md` and `documentation/user-documentation/getting-started/configuration.md`, evidenced by `product/specs/notifications.md`, `src/remote/catalog-push.ts`, `src/notifications/config.ts`, and `src/config.ts`.

* pull-request-review (3/10) — 16 correct, 3 missing, and 0 wrong of 19 facts: missing are that references to other tasks provide detection guidance only and do not redirect implementation or substitute a human-only handoff, the final-recovery checkout-reset condition (only when clean with no branch-missing commits) with branch-dependency reinstall after manifest/lockfile change, and that a delegated step's checks measure from where its first attempt started with multi-commit publications reviewed as a range. Fix in `documentation/user-documentation/workflows/pull-request-review.md`, evidenced by `product/specs/pull-request-review.md`, `ai/guidelines/harness-delegation.md`, `ai/tasks/feature/build-a-complex-feature.md`, and `ai/tasks/feature/review-pull-request.md`.

* pull-request-testing (3/10) — 17 correct, 1 missing, and 0 wrong of 18 facts: missing is that a delegated feature-workflow test run installs nothing in its fresh workspace before its own preparation on `master` and its audited update. Fix in "Which branch runs" in `documentation/user-documentation/workflows/testing-a-pull-request.md`, evidenced by `product/specs/pull-request-testing.md` and `ai/tasks/feature/build-a-complex-feature.md`.

* quit-confirmation (3/10) — 15 correct, 3 missing, and 0 wrong of 18 facts: missing are that `Enter` runs whichever button is currently selected in the plain quit dialog, that while a save runs repeated `y`, `Enter` on **Save**, and clicks on it do nothing, and that modal trapping continues through every prompt in a quit walk with no gap including `Cmd+W`/`Ctrl+W` doing nothing for the whole walk. Fix in `documentation/user-documentation/command-bar/commands.md` and `help/quit.md`, evidenced by `product/specs/quit-confirmation.md`, `web/src/QuitDialog/QuitDialog.tsx`, and `web/src/unsaved-work/SaveChangesDialog.tsx`.

* scheduling (3/10) — 15 correct, 4 missing, and 0 wrong of 19 facts: missing are the verbatim section titles `System Schedules`/`Tab Schedules`, docked Next Run showing time-of-day only (paused shown whole), schedules initial-selection/scroll/trash-and-`+` selection preservation, and the exact picker message `No valid runscripts. Add a valid .rs file under .janissary/scripts.` Fix in `documentation/user-documentation/automation/scheduling.md` (keys possibly also in `help/keys.md`), evidenced by `product/specs/scheduling.md`, `web/src/plugins/schedules/SchedulesRows.tsx`, and `web/src/ScheduleLaunchDialog/ScheduleDialog.tsx`.

* script-runner (3/10) — 15 correct, 1 missing, and 0 wrong of 16 facts: missing is the failure-step instruction to search the retained log path with `rg -n` or read the original log instead of quoting a tool excerpt, which appears only in agent playbooks while user docs say only to read/search the retained log. Fix in `documentation/user-documentation/command-bar/checking-your-changes.md` (and optionally the `$janissary` section of `documentation/user-documentation/command-bar/tasks.md`), evidenced by `product/specs/script-runner.md`, `scripts/run.mjs`, and `ai/tasks/workspace/open-feature-pull-request.md`.

* shell (3/10) — 15 correct, 2 missing, and 0 wrong of 17 facts: missing are the exact startup flags (bash `--norc --noprofile`, zsh `--no-rcs`; docs state only that startup files are skipped) and that command plus completion sentinel are written as one shell line. Fix in `documentation/user-documentation/command-bar/shell.md`, optionally noting captured `!` in `help/shell.md`, evidenced by `product/specs/shell.md`, `src/shell/startup.ts`, and `src/shell/command-input.ts`.

* sql-database (3/10) — 18 correct, 1 missing, and 0 wrong of 19 facts: missing is that selecting a different table/view, or displaying a console result with a different statement or set of columns, resets widths to automatic rather than carrying manual resize widths over. Fix beside the resize/automatic-fit discussion in `documentation/user-documentation/tab-types/sql-browser.md`, evidenced by `product/specs/sql-database.md` and `web/src/plugins/sql/ColumnResizeHandle.tsx`.

* transcript (3/10) — 15 correct, 1 missing, and 0 wrong of 16 facts: missing is that no wheel handler or step is set, so a wheel tick moves by the platform default (browser scrolling for the transcript, terminal scrolling in a shell tab), not by a fixed number of lines. Fix in `documentation/user-documentation/getting-started/keyboard.md` (optionally the shell section of `help/keys.md`), evidenced by `product/specs/transcript.md` and `web/src/shared/transcript/useTranscriptScroll.ts`.

* websocket-rpc (3/10) — 15 correct, 2 missing, and 0 wrong of 17 facts: missing are that page-load requests never start a countdown on their own (only a disconnect does), and explicit wording that layout survives reconnect. Fix with one clarifying sentence each in `documentation/user-documentation/getting-started/startup.md` and `documentation/user-documentation/getting-started/sleep-and-resume.md`, evidenced by `product/specs/websocket-rpc.md`, `src/index.ts`, and `web/src/shared/ws/ws.ts`.

## development

## deferred

## declined

## resolved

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
