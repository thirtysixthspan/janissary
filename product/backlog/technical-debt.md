# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Move the `src/harness/keep/alive-*` files into `src/harness/keep/alive/`.
Complexity: 5/10, Risk: 3/10
Move `alive-keys.ts`, `alive-setting.test.ts`, `alive-setting.ts`, `alive-state.test.ts`, `alive-state.ts`, `alive-unobserved.ts`, `alive.test.ts`, and `alive.ts` from `src/harness/keep/`. The group has 4 prefixed sources and 3 colocated tests. Rename the bare `alive.ts` to `index.ts` and its test to `index.test.ts`. The target directory is new. About 32 outside files need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/keep/alive-*` prefix.
The harness uses these modules to validate the ping interval, track unsent drafts and quiet turns, and report keep-alive state. A reader tracing a ping through `keep/` has to pick out each helper by name, and every new helper has to repeat `alive-`.
A missed import of `alive-setting.ts` would break the shared setting checks in local launches and remote frame decoding. Type checking should catch stale paths across those callers.


* Move the `src/harness/role/tab-*` files into `src/harness/role/tab/`.
Complexity: 3/10, Risk: 2/10
Move `tab-attempt.test.ts`, `tab-attempt.ts`, `tab-capture.ts`, and `tab-walk.ts` from `src/harness/role/`. The group has 3 prefixed sources and 1 colocated test. There is no bare `tab.ts` entry. The target directory is new. One outside file needs an import path change. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/role/tab-*` prefix.
The interactive role walk builds each attempt, reads its tab capture and decides when to advance. The flat names make it harder to follow that sequence among other role helpers and force each new step to repeat `tab-`.
A stale `tab-walk.ts` import in `src/harness/manager.ts` would prevent interactive role launches. The compiler can check that import and the driver’s references to the attempt and capture helpers.


* Move the `src/remote/serve/acp-*` files into `src/remote/serve/acp/`.
Complexity: 4/10, Risk: 2/10
Move `acp-frames.test.ts`, `acp-frames.ts`, `acp-loop.test.ts`, `acp-loop.ts`, `acp-shutdown.ts`, `acp.test.ts`, and `acp.ts` from `src/remote/serve/`. The group has 3 prefixed sources and 3 colocated tests. Rename the bare `acp.ts` to `index.ts` and its test to `index.test.ts`. The target directory is new. About 4 outside files need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/serve/acp-*` prefix.
The remote server routes ACP frames, runs the agent loop and shuts down sessions. The flat listing scatters those steps among other remote services and requires each new session helper to repeat `acp-`.
A stale import in `src/remote/serve/provision.ts` could keep remote ACP sessions from starting. Type checking and the frame and loop tests cover the affected module links.


* Move the `src/remote/serve/delegation-*` files into `src/remote/serve/delegation/`.
Complexity: 4/10, Risk: 2/10
Move `delegation-attach.ts`, `delegation-launch.ts`, `delegation-role-token.ts`, `delegation-role-walk.ts`, `delegation-roles.test.ts`, `delegation-roles.ts`, `delegation-terminal.ts`, and `delegation.ts` from `src/remote/serve/`. The group has 6 prefixed sources and 1 colocated test. Rename the bare `delegation.ts` to `index.ts`. The target directory is new. About 3 outside files need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/serve/delegation-*` prefix.
Remote delegation launches child runs, attaches to them, walks role choices and delivers terminal output. The flat tree makes the handoff between these stages harder to trace and repeats `delegation-` on every new helper.
A missed path in `src/remote/serve/provision.ts` could prevent the server from wiring up child runs. The compiler can check that import and the links between the role driver and its terminal helpers.


* Move the `src/remote/serve/detach-*` files into `src/remote/serve/detach/`.
Complexity: 4/10, Risk: 2/10
Move `detach-capture.ts`, `detach-query.test.ts`, `detach-query.ts`, `detach-terminate.ts`, and `detach.ts` from `src/remote/serve/`. The group has 3 prefixed sources and 1 colocated test. Rename the bare `detach.ts` to `index.ts`. The target directory is new. About 6 outside files need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/serve/detach-*` prefix.
Detached peers handle capture requests, relay queries and terminate sessions. Grouping these operations would make the peer lifecycle easier to follow and remove the need to repeat `detach-` on future helpers.
A stale import in `src/sessions/store.ts` could interrupt parked session handling. The compiler checks the path and the query tests exercise the relay calls.


* Move the `src/remote/serve/processes-*` files into `src/remote/serve/processes/`.
Complexity: 5/10, Risk: 2/10
Move `processes-browser-lazy.test.ts`, `processes-browser.test.ts`, `processes-cwd.ts`, `processes-delegating.ts`, `processes-detect.ts`, `processes-dispose.ts`, `processes-reads.ts`, `processes-store.ts`, `processes-types.ts`, `processes-writes.ts`, `processes.test.ts`, and `processes.ts` from `src/remote/serve/`. The group has 8 prefixed sources and 3 colocated tests. Rename the bare `processes.ts` to `index.ts` and its test to `index.test.ts`. The target directory is new. About 12 outside files need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/serve/processes-*` prefix.
The remote process table tracks working directories, harness activity, input, stored state and resource cleanup. A dedicated directory would make the read and write paths easier to find and remove `processes-` from every new table helper.
Missing an import in `src/remote/serve/provision.ts` could prevent remote processes from starting. Check the browser mocks in both browser tests as well as the table imports, since an outdated mock can load a real dependency.


* Move the `src/remote/serve/root-*` files into `src/remote/serve/root/`.
Complexity: 4/10, Risk: 2/10
Move `root-lock.test.ts`, `root-lock.ts`, `root-offer.test.ts`, `root-offer.ts`, `root-settle.test.ts`, `root-settle.ts`, `root.test.ts`, and `root.ts` from `src/remote/serve/`. The group has 3 prefixed sources and 4 colocated tests. Rename the bare `root.ts` to `index.ts` and its test to `index.test.ts`. The target directory is new. One outside file needs an import path change. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/serve/root-*` prefix.
The remote server resolves the project root, locks a clone target, offers the clone and settles the workspace. The flat layout makes those steps harder to trace and requires each new provisioning helper to repeat `root-`.
A stale `root-settle.ts` import in `src/remote/serve/index.ts` could stop remote provisioning. Type checking and the lock, offer and settlement tests cover the links between the helpers.


## deferred

* Move the `src/harness/transcript/opencode-*` files into `src/harness/transcript/opencode/`.
Complexity: 4/10, Risk: 2/10
Move `opencode-db.ts`, `opencode-poll.ts`, `opencode-v2.ts`, `opencode.test.ts`, and `opencode.ts` from `src/harness/transcript/`. The group has 3 prefixed sources and 1 colocated test. Rename the bare `opencode.ts` to `index.ts` and its test to `index.test.ts`. The target directory is new. One outside file needs an import path change. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/transcript/opencode-*` prefix.
The OpenCode transcript reader selects a SQLite layout, polls sessions and renders message parts. The flat directory makes it harder to find the schema helpers beside the reader and gives each new layout a redundant `opencode-` prefix.
`eslint.test-lint.mjs` keys the `verifyLateDatabaseAndChild` exception by `src/harness/transcript/opencode.test.ts`. Before the move, make the exception cover `src/harness/transcript/opencode/index.test.ts` so lint still recognizes the helper. A stale import in `src/harness/transcript/sources.ts` would also prevent the reader from loading.


* Move the `src/plugins/api/topics-*` files into `src/plugins/api/topics/`.
Complexity: 5/10, Risk: 3/10
Move `topics-commands.ts`, `topics-connections.ts`, `topics-models.ts`, `topics.test.ts`, and `topics.ts` from `src/plugins/api/`. The group has 3 prefixed sources and 1 colocated test. Rename the bare `topics.ts` to `index.ts` and its test to `index.test.ts`. The target directory is new. About 9 outside files need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/api/topics-*` prefix.
The plugin API defines notification payloads and actions for commands, connections and models, then combines them in the topic unions. The flat layout makes the individual contracts harder to find and requires every new topic module to repeat `topics-`.
`eslint.server-plugin-boundaries.mjs` permits `../api/topics-commands.js` in `src/plugins/commands/topic.ts` and `../api/topics-connections.js` in `src/plugins/connections/topic.ts` and `src/plugins/connections/topic-actions.ts`. Extend the exact paths and regexes to accept `../api/topics/commands.js` and `../api/topics/connections.js` before moving, or lint will reject the adapters. Update the matching examples in `src/eslint-plugin-boundaries.test.ts` so they exercise the new paths.


* Move the `src/plugins/host-*` files into `src/plugins/host/`.
Complexity: 6/10, Risk: 3/10
Move `host-channels.ts`, `host-dispose.ts`, `host-records.ts`, `host-state.test.ts`, `host-state.ts`, `host.test.ts`, and `host.ts` from `src/plugins/`. The group has 4 prefixed sources and 2 colocated tests. Rename the bare `host.ts` to `index.ts` and its test to `index.test.ts`. The target directory is new. About 30 outside files need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/host-*` prefix.
The tab plugin host builds records, subscribes to channels, delivers state and disposes activations. A directory would put those lifecycle steps beside the host class and spare each new helper the `host-` prefix.
`eslint.server-plugin-boundaries.mjs` must recognize `src/plugins/host/` as host infrastructure before the move. Otherwise the concrete plugin rules reject its core imports and `eslint.plugin-boundaries.mjs` rejects callers such as `src/plugins/teardown.ts` importing `./host/dispose.js`. Update the host examples in `src/eslint-plugin-boundaries.test.ts` for the new depth. `src/plugins/host.test.ts` also reads `catalog.ts` relative to `import.meta.url`. Make that lookup independent of the test location first, or `src/plugins/host/index.test.ts` will look for a missing `src/plugins/host/catalog.ts`.


* Move the `src/plugins/launch/tab-*` files into `src/plugins/launch/tab/`.
Complexity: 5/10, Risk: 3/10
Move `tab-label.ts`, `tab-remote-reuse.ts`, `tab-remote.test.ts`, `tab-remote.ts`, `tab.test.ts`, and `tab.ts` from `src/plugins/launch/`. The group has 3 prefixed sources and 2 colocated tests. Rename the bare `tab.ts` to `index.ts` and its test to `index.test.ts`. The target directory is new. About 3 outside files need import path changes. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/launch/tab-*` prefix.
The launch capability chooses tab labels, provisions workspaces and reuses remote tabs. The flat layout makes the local and remote paths harder to follow together and adds `tab-` to every new launch helper.
`eslint.server-plugin-boundaries.mjs` grants host access to `src/plugins/launch/*.ts` only one level deep. Add a host rule for `src/plugins/launch/tab/*.ts` that accounts for the extra parent level before moving. Otherwise imports such as `../../../harness/remote-launch.js` in `src/plugins/launch/tab/remote.ts` will fail lint. Update the launch examples in `src/eslint-plugin-boundaries.test.ts` to cover the new paths and depth.


* Move the `src/plugins/models-*` adapter into `src/plugins/models/`.
Complexity: 4/10, Risk: 3/10
Move `models-topic.ts` from `src/plugins/`. The group has 1 prefixed source and 0 colocated tests. There is no bare `models.ts` entry. The existing directory contains `manifest.ts`, `activate.ts`, `shared.ts`, `activate.test.ts` and `shared.test.ts`. The adapter supplies the topic that the activation consumes. One outside file needs an import path change. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/models-*` prefix.
The adapter reads the model list, subscribes to changes and handles the reload, refresh and delete actions sent by the models tab. Keeping it outside the directory makes the data source harder to find and asks every new adapter helper to repeat `models-`.
`eslint.plugin-boundaries.mjs` blocks `src/plugins/topics.ts` from importing `./models/topic.js`. `eslint.server-plugin-boundaries.mjs` would also reject the adapter’s `../../managers.js`, `../../bus.js` and `../api/topics-models.js` imports. Before moving, grant the registry and adapter the same narrow exceptions as the commands topic and prevent the models plugin from importing the adapter directly.


## declined
