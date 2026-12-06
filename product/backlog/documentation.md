# documentation

## ready

## development

* remote-server (7/10) — Of 18 groups, 10 are correct, 6 missing or partial, and 2 wrong: `documentation/user-documentation/advanced-agents/remote-agents.md` wrongly says captures, recordings, and busy detection are worked out locally while connected, whereas gate detection, auto-approve, busy/ready, and captures are computed in `janus remote-serve` per `src/remote/serve-processes-detect.ts` and only recordings are local. `documentation/user-documentation/advanced-agents/mcp-server.md` also wrongly presents remote calls as travelling locally with only `question` accepted, whereas the far side answers `memory` and `web` itself and relays only `question`. Add the Node floor refusal `Remote Node.js is <version>. Update it to 24.10.0 or later.`, pinned saved endpoints, MCP port collision, remote memory SQL timeout and 64 MiB cap, launch sweeps, and run-clone errors to the remote pages, with ground truth in `product/specs/remote-server.md`.

* roles (7/10) — Of 103 propositions, 61 are correct, 40 missing, and 2 wrong: `documentation/user-documentation/tab-types/roles.md` says tell starts with every native command except `tab` instead of thirty-four of thirty-six excluding `memory export` per `help/tell.md` and `src/plugins/roles/default-roles.ts`, and `documentation/user-documentation/automation/monitoring.md` wrongly requires a persona role to exist in the roles file instead of built-in-or-file resolution in `src/acp/ask-role.ts`. Missing include singleton open-or-focus, no file extensions claimed, never docked, `roles list` reload and order facts, seven default descriptions verbatim, picker search rules, editing safeguards, and any-role resolution wholesale-replacement consequences. Fix in `documentation/user-documentation/tab-types/roles.md` and `documentation/user-documentation/automation/monitoring.md`.

* root-path (5/10) — Of 31 facts, 29 are correct, 1 missing, and 1 wrong: `documentation/user-documentation/getting-started/tabs.md` states the `$workspace` fallback as a tab whose shell lives on another host, whereas `src/tab/view.ts` triggers it when the clone directory is gone or a remote channel no longer knows its workspace, and ordinary remote tabs correctly show `$workspace/<name>`. Missing is the titlebar purpose of telling several project windows and the running version apart beside the existing format sentence in the same section. Rewrite the fallback sentence and add the purpose in `documentation/user-documentation/getting-started/tabs.md`, ground truth in `product/specs/root-path.md`.

* sandbox (7/10) — Of 29 groups, 16 are correct, 10 missing, and 3 wrong: `documentation/user-documentation/advanced-agents/workspacing.md` blanket claims of no editing elsewhere, blocked other-project reads, and installation off limits including `node_modules` are contradicted by narrow HOME and package-tree exceptions in `src/sandbox/profile.ts`, `src/sandbox/paths.ts`, and `src/sandbox/install-reads.ts`. Missing exact inventories include write/read carve-outs, secret denies, environment scrub names such as `GNUPGHOME` and `KRB5CCNAME`, `GH_CONFIG_DIR`, keychain-refresh paths, guard redirect limits, separate browser profile with `MAC_CHROMIUM_TMPDIR`, operator-only `URLBlocklist`, and ACP private scratch. Amend Workspacing with harness, tokens, and ACP cross-links rather than a new page, ground truth in `product/specs/sandbox.md`.

* scheduling (7/10) — Of 62 facts, 41 are correct, 19 missing, and 2 wrong: the system usage quoted in `documentation/user-documentation/automation/scheduling.md` omits pause and resume from `src/schedule/usage.ts`, and its missed-run paragraph wrongly includes paused entries that `src/schedule/system/boot-recovery.ts` excludes from missed recovery. The pause cluster is missing throughout the user guide, including `schedule system pause <name>` and resume syntax and errors, `Pause schedule <id>` and `Resume schedule <id>` controls, failed-save behavior, and completion offers, plus exact schedules-table headings and harness one-per-tick delivery. Fix in `documentation/user-documentation/automation/scheduling.md`, `help/schedule.md`, and `help/schedules.md`, ground truth in `product/specs/scheduling.md`.

* script-runner (8/10) — Of 16 facts, 2 are correct, 14 missing, and 0 wrong: `documentation/user-documentation/command-bar/tasks.md` gives `$janissary/scripts/run.mjs <script>` and working-directory behavior but omits argument passthrough, resolution order `<name>.mjs` then `<name>.sh` then `<name>`, bash versus node execution, exit-status passthrough, `run: script not found: <name>`, the `Available scripts:` listing rules, and quiet-mode behavior for `pr-check-gate --quiet` and `pr-rebase`. Expand the `$janissary` section of `documentation/user-documentation/command-bar/tasks.md`, optionally cross-linked from `documentation/user-documentation/advanced-agents/workspacing.md`, with ground truth in `product/specs/script-runner.md` and `scripts/run.mjs`.

* scripts-tab (4/10) — Of 60 facts, 49 are correct, 11 missing, and 0 wrong: add to `documentation/user-documentation/tab-types/scripts.md` the clock and `+` accessible names, row button icon identities, double-click on a row button not opening the row, single click selecting without changing the active tab, keys on the split control, scrolling the selected row into view, oversized-duplicate refusal naming the copy, selection clear and retain rules on delete, and dialog second-click swallowing. Keep `help/scripts.md` terse, with ground truth in `product/specs/scripts-tab.md`, `web/src/plugins/scripts/ScriptsTab.tsx`, and `src/plugins/runscript-topic-actions.ts`.

* search-tab (4/10) — Of 110 facts, 89 are correct, 20 missing, and 1 wrong: `documentation/user-documentation/command-bar/project-search.md` says a wrapped match line shows instead of neighbouring lines, whereas `web/src/plugins/search/match-window.ts` supplies neighbouring lines up to the remaining display lines. Missing include `Ctrl+Shift+F` elsewhere pending source reconciliation in `web/src/shared/app-chords.ts`, searched-once seeding, split-control header, shell-identical bar styling, empty query history, toggle persistence edges, own-list ghost completion, result order and context cutting, publish granularity, generic failure reasons, focus and scroll rules, and no-browser self-closure. Destination is `documentation/user-documentation/command-bar/project-search.md` with persistence edges in `documentation/user-documentation/getting-started/configuration.md`, ground truth in `product/specs/search-tab.md`.

* send (3/10) — Of 25 facts, 22 are correct, 3 missing counting one internal mechanism, and 0 wrong: add to `documentation/user-documentation/command-bar/send.md` that a provisioning plugin or shell tab is accepted and enqueued before it owns a terminal, and explicitly that `exit`, like `close`, receives unquoted completion because it reads the entire remaining text as the name. The Codex bracketed-paste framing in `src/harness/input.ts` is internal-only and needs no user sentence. Ground truth is `product/specs/send.md`, `src/commands/send.ts`, and `src/completion/target-handlers.ts`.

* sessions-tab (7/10) — Of 86 facts, 62 are correct, 22 missing, and 2 wrong: `documentation/user-documentation/tab-types/sessions.md` wrongly says a legacy agent-only record still appears as detached, whereas `src/sessions/rows.ts` filters agent processes out, and wrongly gives an unqualified failed-terminate notification that `src/sessions/actions.ts` posts only on the rejection path. Missing include fixed actions-column width and row padding, docked indent and wrapping, glyph and hover treatment, saved-name persistence, restored MCP and Memory launch rules, original-label MCP routing, ssh-versus-joined Close distinction, metadata placement, and dialog focus landing. Fix in `documentation/user-documentation/tab-types/sessions.md` mirrored in `help/sessions.md`, ground truth in `product/specs/sessions-tab.md`.

* shell (5/10) — Of 27 facts, 23 are correct, 3 missing, and 1 wrong in one instance: `documentation/user-documentation/command-bar/shell.md` gives shorthand `connections close shell`, whereas `src/plugins/connections/parse.ts` requires `connections close shell:<name>` as `documentation/user-documentation/command-bar/connections.md` correctly states. Add to the captured-shell section of `documentation/user-documentation/command-bar/shell.md` lazy first-use spawn, literal starting-directory handling for quotes, dollar signs, backticks, and newlines, and the truncation note appearing during streamed progress. Ground truth is `product/specs/shell.md` and `src/shell/manager.ts`; `help/shell.md` documents the interactive tab, not captured execution.

* shell-tab (4/10) — Of 29 groups, 24 are correct, 5 missing, and 0 wrong: add to `documentation/user-documentation/command-bar/shell.md` the terminal focus line, its no-columns cost, hidden waiting prompt, `ZDOTDIR` restoration, startup-output clearing, and bold prompt and command. Add to `documentation/user-documentation/advanced-agents/acp-agent.md` the subagent durable-record marker, caller-supplied pending echo, and marker tooltip and accessible-name rules, with brief mirrors in `help/ask.md`, `help/tell.md`, and `help/subagent.md`, ground truth in `product/specs/shell-tab.md`.

* sidebars (5/10) — Of 41 facts, 34 are correct, 5 missing in explicit form, and 2 wrong rows: `help/commands.md` rows for `monitors left` and `monitors right` claim sidebar docking with no implementation in `src/commands/monitor.ts`, which matches only bare `monitors`, and generic bundled-plugin wording in `documentation/user-documentation/getting-started/tabs.md` and `help/tab.md` omits the hosts exception enforced in `src/tab/dock.ts`. Missing include fixed-width sidebar labels, named dock refusals for harness, editor, and monitor tabs, hidden records counted in visible `tab move`, widths kept on centre collapse, and multi-client last-report-wins. Fix in `documentation/user-documentation/getting-started/tabs.md`, `help/tab.md`, and `help/commands.md`, ground truth in `product/specs/sidebars.md`.

* sleep-and-resume (5/10) — Of 36 facts, 34 are correct, 1 missing, and 1 wrong: `documentation/user-documentation/getting-started/sleep-and-resume.md` says the tab notes dropped detached output generically, whereas `src/remote/manager-reports.ts` skips harness tabs and `src/remote/attach.test.ts` verifies harness logs stay untouched, and the log wording that output was dropped to limit memory use is absent everywhere. Correct the Remote sessions section to state the non-harness restriction and the memory-limit reason, optionally cross-referenced from `documentation/user-documentation/advanced-agents/remote-agents.md`, ground truth in `product/specs/sleep-and-resume.md`.

* sql-database (6/10) — Of 27 groups, 16 are correct, 11 missing mostly in part, and 0 core-wrong with one minor basename wording error: remote memory store tabs are wholly absent, including `Remote SQL request timed out.`, the 64 MiB artifact cap, and `No memory store "<id>".`, and path-backed labels remove exactly one trailing `.sqlite` case-insensitively rather than stating basename. Missing micro-facts span closed-tab restart, failed-read retention, filter tooltips and Cancel, copy Dismiss, row-highlight scrolling, history scope, and dropdown-only-named non-goals. Fix in `documentation/user-documentation/tab-types/sql-browser.md` with entry-point patches to `documentation/user-documentation/tab-types/file-navigator.md`, `documentation/user-documentation/tab-types/opening-files.md`, and `help/sql.md`, ground truth in `product/specs/sql-database.md`.

* ssh-config-host-patterns (8/10) — Of 21 facts, 1 generic fact is correct, 20 missing, and 0 wrong: add to the import/export section of `help/hosts.md`, which feeds the generated hosts command-reference page, the Host pattern rules that `*` matches any part, `?` matches one character, matching ignores case, leading `!` excludes, literal bracket and backslash names match their own spelling, and an empty name is never literal. Also add bracketed-alias outcomes, the 1024-character and three-wildcard complexity limits, `**` counting as one wildcard, uncapped `?`, refused negated blocks contributing nothing, and continued reading of the rest of the configuration. Ground truth is `product/specs/ssh-config-host-patterns.md`, `src/plugins/hosts/ssh-config/parse.ts`, and `src/plugins/hosts/ssh-config/pattern-limits.ts`; no `*host*.md` page exists under `documentation/user-documentation/`.

* ssh-tab (4/10) — Of 47 facts, 44 are correct, 3 missing, and 0 wrong: add to `documentation/user-documentation/advanced-agents/harness.md` and mirror in `help/ssh.md` the imported-alias launch consequence that only destination, user, and port are kept so a named `IdentityFile` block no longer matches a real-destination launch while `Host *` or real-destination blocks still apply. Also add that `-w` is ssh tunnel-device forwarding with no workspace use, and re-verify before publishing the spec claim that `ssh` remains listed for shell-pipeline detection, since no such list was found in `src/` or `web/src`, ground truth in `product/specs/ssh-tab.md` and `src/ssh-saved-host.ts`.

* state-directory (6/10) — Of 31 facts, 23 are correct, 8 missing, and 0 wrong: add memory-store retention under `logRetentionInDays` judged as one database/WAL/shared-memory unit with WAL-first removal to `documentation/user-documentation/getting-started/configuration.md` and `help/memory.md`, remote-host sweeps with no per-run clear to `documentation/user-documentation/advanced-agents/remote-agents.md` and `documentation/user-documentation/getting-started/startup.md`, and conditional lock release, server-log direct regular-file scope, and hosts save preservation to `documentation/user-documentation/getting-started/startup.md` and `help/hosts.md`. Ground truth is `product/specs/state-directory.md`, `src/memory/directory.ts`, and `src/remote/serve-root-settle.ts`.

* subagent (6/10) — Of 40 facts, 25 are correct, 14 missing, and 1 wrong: `help/subagent.md` overgeneralizes that subagent must be granted to the caller role, whereas the typed path in `src/subagent/command-policy.ts` has no caller-role grant check and only the ACP gate in `src/acp/tool-table.ts` applies grants. Missing verbatim facts include both `Usage: subagent` forms, `Subagent: unknown role "<trimmed input>".`, `Subagent: the <canonical role> role lists no models.`, provider-id semantics, entry fallback exhaustion, verbatim output preservation, `<final_result>` extraction fallback, delivery echo, `git clone cancelled.`, and first-entry record model rules. Destination is `help/subagent.md` as rendered in the command reference, ground truth in `product/specs/subagent.md` and `src/subagent/`.

* tab-completion (4/10) — Of 70 facts, 58 are correct, 12 missing, and 0 wrong: add to `documentation/user-documentation/command-bar/tab-completion.md` the `files` trailing-root completion, the shared read root for `file glob`, `grep`, `list`, `ls`, `stat`, `exists`, `head`, and `tail`, no candidates under other `file` and `web` subcommands, `file grep` committed-value consumption, and saved-host token eligibility, leading-hyphen, real-`on` clause, text-after-cursor, shared-prefix, and trailing-space rules. Mirror the key summary in `help/keys.md`, ground truth in `product/specs/tab-completion.md` and `src/completion/`.

* tab-navigator (3/10) — Of 24 facts, 23 are correct, 1 missing, and 0 wrong in the docs: add to the Opening section of `documentation/user-documentation/command-bar/tab-navigator.md` the guarantee that the navigator overlays whichever tab was focused when it opened, never a different unrelated tab. No change is needed in `help/nav.md` for `nav` syntax, and the spec clause that a renamed tab underlying label is not searched is stale against `web/src/pickers/tab-nav-match.ts`, which searches both label and alias as the docs correctly state.

* tab-plugins (5/10) — Of 13 user-visible groups, 10 are correct, 2 missing only a subfact, and 1 wrong: `documentation/user-documentation/command-bar/plugins.md` sample `shell 1.0.0 api=3 state=declared` and restart-to-declared claim are wrong because startup activates `shell` for the launch `janus` tab in `src/launch-shell.ts` before a user can run `plugins`. Add that the shell command bar submits on `Ctrl+Enter` in `documentation/user-documentation/getting-started/keyboard.md` and `help/keys.md`, and document schedules pause and resume icons with labels `Pause schedule <name>` and `Resume schedule <name>` and paused `paused` next run in `documentation/user-documentation/automation/scheduling.md` and `help/schedules.md`. Ground truth is `product/specs/tab-plugins.md`; plugin-author API contracts remain internal.

* tabs (7/10) — Of 24 groups, 22 are correct, 0 standalone missing, and 2 wrong: `documentation/user-documentation/getting-started/tabs.md` presents only four metadata flags while `web/src/shared/tab/flag-display.ts` also defines Auto-resume, MCP server, and Memory states, with the Memory flag wholly absent from user documentation, and its alias sentence wrongly says `send`, `queue`, and `schedule … in <tab>` cannot reach a tab by a spaced alias although `src/commands/send.ts` and `src/commands/queue.ts` parse quoted first tokens. Fix the flag enumeration with a Memory paragraph and the alias-routing sentence in `documentation/user-documentation/getting-started/tabs.md`, with a possible harness cross-link in `documentation/user-documentation/advanced-agents/harness.md`, ground truth in `product/specs/tabs.md`.

* task-picker (6/10) — Of 101 counted facts, 53 are correct, 47 missing, and 1 wrong: the picker core in `documentation/user-documentation/command-bar/tasks.md` is thorough, but shipped tasks it launches are documented only as choosing summaries, with `create-a-feature-map`, standalone `research-a-feature`, and the safeguards of `remove-an-existing-feature` and `find-bugs` absent. Missing blocked contracts include `Status: blocked` with `Reason: explicit pull request number, #number, or PR URL required`, the `fix-build` reason and `complete; no failure on master` outcome, and preservation negative-assertion-plus-named-test requirements. The wrong statement in `documentation/user-documentation/workflows/pull-request-review.md` says an over-target subplan split is blocked until divided again, contradicting the no-resplit rule in `ai/tasks/planning/decompose-plan.md`, and the stale `auto-build-a-feature` spec section should be fixed in `product/specs/task-picker.md` rather than documented. Destination is mainly `documentation/user-documentation/command-bar/tasks.md`.

* transcript (4/10) — Of 39 facts, 35 are correct, 4 missing, and 0 wrong: add the one-line-per-tick wheel step beside the scrolling keys in `documentation/user-documentation/getting-started/keyboard.md`, and verify before documenting the prompt-bar scrollbar and terminal-move pair from `product/specs/transcript.md`, since source searches found no current implementation of the prompt-bar scrollbar or exact `open in terminal` and `(ran in terminal)` strings. If current, document the scrollbar in the keyboard guide and the terminal-move action and end state in `documentation/user-documentation/command-bar/shell.md` with a tabs cross-reference; all other scrolling, follow, link, and ANSI behavior is already correct.

* video-tab (5/10) — Of 42 facts, 33 are correct, 8 missing, and 1 wrong: `help/video.md` says a snapshot destination is a `.png` or `.jpg`, whereas `src/plugins/video/snapshot.ts` also accepts `.jpeg` as `documentation/user-documentation/tab-types/video-player.md` correctly states. Add to `documentation/user-documentation/tab-types/video-player.md` the specific non-remote snapshot refusal lines with nothing written, outcome lines for saved, no-frame, and ffmpeg-not-installed cases, other failures showing ffmpeg first complaint, failed snapshots never disabling the plugin, lowest-unused capture numbering with reuse after delete, silent autoplay refusal with nothing muted, and right-aligned × placement. Ground truth is `product/specs/video-tab.md`.

* web-fetch (5/10) — Of 64 facts, 47 are correct, 16 missing, and 1 wrong: `documentation/user-documentation/advanced-agents/mcp-server.md` claims the server offers only `question`, contradicting `help/mcp.md` and the implemented `web` tool in `src/mcp/web-tool.ts` with worked example `{"action":"fetch","url":"https://example.com/","provider":"local"}`. Missing are explicit-provider check order, TinyFish `bot_blocked` and private-host refusal, `provider failed: module has no fetch` and `provider failed: fetch did not return a page`, cache key lowercasing, the fetch primer untrusted-data sentence, gate precedence, cancellation no-disable, and far-side MCP outage behavior with a separate endpoint cache. Add an MCP fetch section and corrections to `documentation/user-documentation/advanced-agents/mcp-server.md` plus missing clauses in `help/web.md` and `documentation/user-documentation/advanced-agents/acp-agent.md`, ground truth in `product/specs/web-fetch.md`.

* web-search (6/10) — Of 34 clusters, 24 are correct, 9 missing, and 1 wrong: `documentation/user-documentation/advanced-agents/mcp-server.md` describes only the `question` tool, whereas `help/mcp.md` and `src/mcp/tools.ts` provide a `web` tool with `action` set to `search`. Missing are the worked call `{"action":"search","query":"IANA example domains","results":3}`, strict MCP search fields and defaults, far-side answering through a link outage, remote answers printed unchanged, dedupe and truncation edges, disabled-provider attribution with no re-enable command, search-capable manifest criterion, cancellation micro-rules, and plain-spawn exported token inheritance. Correct the inventory and add a web search section to `documentation/user-documentation/advanced-agents/mcp-server.md` and patch `help/web.md`, ground truth in `product/specs/web-search.md`.

* websocket-rpc (3/10) — Of 22 user-visible facts, 19 are correct, 3 missing, and 0 wrong, with wire-protocol mechanics excluded as internal: add the launch guarantee that a session does not sit on `Connecting…` when an early snapshot arrived before ready to `documentation/user-documentation/getting-started/startup.md`, and add to `documentation/user-documentation/getting-started/sleep-and-resume.md` and `documentation/user-documentation/getting-started/tabs.md` that the newest PTY attachment keeps live output when an earlier attachment is released and that a stale replaced-generation exit is a no-op while a current exit closes the shell. Ground truth is `product/specs/websocket-rpc.md`; envelope, validation, and pluginIntent rules should stay in the spec.

* workspaced-agent (5/10) — Of 56 facts, 48 are correct, 7 missing, and 1 wrong count wording: `documentation/user-documentation/advanced-agents/tokens.md` says “The two harness tokens say nothing either way” although the four harness credentials are `claude-token`, `opencode-token`, `kilo-token`, and `gemini-token` per `src/project/tokens.ts`. Missing are the Claude-trust failure asymmetry, the `!gh auth git-credential` helper reset with `GH_CONFIG_DIR` redirect, the exact Codex include list preserving `janissary`, `root`, and `workspace`, the denied `~/.claude/.credentials.json` carve-in, staging-clone race protections, tracked retention after borrowed-removal failure, and leftover names freed at once while contents delete in the background. Add these to `documentation/user-documentation/advanced-agents/workspaced-agent.md` and fix the token count in `documentation/user-documentation/advanced-agents/tokens.md`, ground truth in `product/specs/workspaced-agent.md`.

## deferred

## declined

## resolved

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
