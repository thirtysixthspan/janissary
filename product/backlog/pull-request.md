<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the containment fix plan's sibling-prefix test, so a regression from the `root + sep` check to a bare prefix check fails a test.

Existing Issue: The `resolveTarget` case meant to pin fix-plan requirement 4, that a sibling such as `site-other` is outside `site`, passes `['..', 'site-other', 'file.txt']`, whose first word already lands on the parent directory and is refused by a bare `startsWith(root)` too, so the test cannot tell the required shape from the one the plan rules out. Severity: 3/10

Existing Risk: 3/10 - A later edit that simplifies `insideRoot` to a bare `startsWith(root)` passes every test, and the handler's last containment guard then lets a word holding `../site-other/...` reach a sibling directory whose name starts with the served directory's name.

Proposal Risk: 1/10 - The sibling case then fails under a bare prefix check. The two other guards in `translatePath` still mean an end-to-end request cannot exercise this layer alone, so the guard stays pinned only at the unit level.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "make the resolveTarget sibling-prefix test distinguish root + sep from a bare startsWith". In `src/serve-web/target.test.ts`, change the case `refuses a sibling whose name starts with the served directory's name` to call `resolveTarget(site, ['../site-other/file.txt'])`, one word holding separators. `path.join` turns it into `<base>/site-other/file.txt`, which a bare `startsWith(site)` accepts and `insideRoot` in `src/serve-web/target.ts` refuses. Keep the expectation `toBeUndefined()`. Verify by temporarily changing `insideRoot` to `return candidate.startsWith(root);`, running `npx vitest run src/serve-web/target.test.ts`, and confirming that this case fails while the others pass, then restore it. No production code changes. The other `target.test.ts` cases, `keeps a path with .. inside the served directory` in `src/serve-web/handler.test.ts`, and `src/serve-web/translate-path.test.ts` must keep passing unchanged.


* Enforce the rule that `src/serve-web/` imports only `node:` built-ins and its own siblings, which today only a code comment states.

Existing Issue: The sandboxed web server can load only `dist/serve-web/`, `src/serve-web/`, the `tsx` closure, and `package.json`, so one import from elsewhere in `src/` breaks every workspaced server, but nothing enforces this beyond a comment in `target.ts`. Severity: 4/10

Existing Risk: 5/10 - A routine refactor, such as importing the shared `containedAbsolute` from `src/path-containment.ts` (the very helper the fix plan had to avoid), passes lint and the default test suite, and workspaced web server tabs then fail to start. Only the opt-in macOS Seatbelt test would catch it.

Proposal Risk: 2/10 - Lint rejects such an import at once. A dynamic `import()` or a package dependency added outside lint's view could still slip past, and the opt-in Seatbelt test remains the only end-to-end check.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "add a lint rule keeping src/serve-web imports inside src/serve-web and node: built-ins". In `eslint.config.mjs`, add a block with `files: ['src/serve-web/**/*.ts']` and `ignores: ['src/serve-web/**/*.test.ts']`. It sets `no-restricted-imports` with patterns that reject any relative specifier leaving the directory (`../*`) and any bare package specifier, with a message saying the sandbox carves in only `dist/serve-web/`, `src/serve-web/`, and the tsx closure (see `src/sandbox/serve-web-reads.ts`). Keep `node:` specifiers allowed. Confirm that the current modules (`handler.ts`, `target.ts`, `translate-path.ts`, `run.ts`, `log.ts`, `pages.ts`, `content-type.ts`, `main.ts`) pass. Then confirm that a temporary `import { containedAbsolute } from '../path-containment.js'` in `src/serve-web/target.ts` is reported, and revert it. Shorten the comment on `insideRoot` in `src/serve-web/target.ts` so it points at the rule. Add one sentence to the `src/serve-web/` part of `product/specs/serve-web.md` or `product/specs/sandbox.md` stating the boundary. Tests (`log.test.ts` imports `../plugins/serve/shared.js`) stay exempt because they never run in the sandbox. Run `$janissary/scripts/run.mjs check-diff`.


* Update the `AGENTS.md` project structure to name the new `serve-web` executable and its server directory, as architecture principle 10 requires.

Existing Issue: `AGENTS.md` still lists `bin/janus.mjs` as the only entry point and says nothing of `bin/serve-web` or `src/serve-web/`, though this pull request adds a second shipped executable and a top-level server directory with its own build and sandbox constraints. Severity: 2/10

Existing Risk: 3/10 - An agent orienting from the project structure misses that `bin/` now holds a package executable on every spawn's PATH and that `src/serve-web/` must stay self-contained, and makes a change that breaks one of them.

Proposal Risk: 1/10 - The structure names both. An agent that skips `AGENTS.md` still learns the constraint only from the specs and the code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "add bin/serve-web and src/serve-web/ to the AGENTS.md project structure". In `AGENTS.md` under "Project structure", next to the `bin/janus.mjs` entry, add a line for `bin/serve-web`: the web server behind `serve web` tabs, a package `bin` entry, with the install's `bin/` put first on every spawn's PATH. Add a line for `src/serve-web/`: the dependency-free Node HTTP server it runs, compiled to `dist/serve-web/`, which imports only `node:` built-ins and its siblings because of the sandbox carve-ins in `src/sandbox/serve-web-reads.ts`. Keep `CLAUDE.md` as the one-line `@AGENTS.md` include. No code or test changes. Check the edit against `ai/guidelines/developer-documentation.md` for wording.


* Handle a server error raised after the web server is listening, which today exits the server with a misleading "Cannot listen" line.

Existing Issue: `run` in `src/serve-web/run.ts` registers its listen-failure `error` listener with `once` and never removes it after `listen` succeeds, so the first later server error, such as an `accept` failure under file-descriptor exhaustion, prints `Cannot listen on port <port>: …` and exits status 1, closing a tab whose server was already serving. Severity: 3/10

Existing Risk: 3/10 - Under a burst of connections that exhausts descriptors, a running server dies with a line that blames the port, where python's server would drop the one connection and keep serving, and the user is sent to debug the wrong cause.

Proposal Risk: 1/10 - A post-listen error is logged and the server keeps running. A persistent error now repeats in the log rather than closing the tab, which is visible but noisy.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "stop treating a post-listen server error as a listen failure in serve-web". In `src/serve-web/run.ts`, keep the listen-failure handler only until `listen` succeeds: name it, and in the `listen` callback call `server.off('error', onListenError)` before printing the startup line. Then attach a separate `server.on('error', …)` that writes one escaped line in python's error-log shape, built with `logLine` from `src/serve-web/log.ts` (for example `- - - [<date>] <message> (<code>)`), and does not exit. Add a case to `src/serve-web/run.test.ts` that starts a server with `run([base], io)`, emits `server.emit('error', Object.assign(new Error('x'), { code: 'EMFILE' }))`, and asserts no exit code was recorded, the output has no `Cannot listen` line, and the server still answers a request. Existing `run.test.ts` cases, including `prints one line and exits 1 when the port is held`, must keep passing. Update the failure list in `product/specs/serve-web.md` to say that an error after listening is logged rather than ending the server.


* Bring `bin/serve-web` under ESLint, which skips it because it has no extension and matches no file glob.

Existing Issue: The lint config matches `src/**/*.ts`, `**/*.mjs`, and `**/*.cjs`, so the extension-free launcher `bin/serve-web` is the only shipped JavaScript in the package that is never linted, unlike its sibling `bin/janus.mjs`. Severity: 2/10

Existing Risk: 3/10 - A later edit to the launcher's signal forwarding or fallback choice can bring in an undefined name or an unhandled path that lint would have flagged, and it ships into every web server tab.

Proposal Risk: 1/10 - The launcher is linted like `bin/janus.mjs`. Lint cannot check that its shebang and executable bit survive, which is a separate check.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "lint the extension-free bin/serve-web launcher". In `eslint.config.mjs`, add `'bin/serve-web'` to the `files` of the block that lints `**/*.mjs` and `**/*.cjs`. If ESLint needs it, also add a `languageOptions` entry for that file with `sourceType: 'module'` and Node globals matching what `bin/janus.mjs` gets. Run `npx eslint bin/serve-web` to confirm that the file is now reported on rather than skipped. A deliberately unused variable, added temporarily, should be flagged. Fix any real findings in `bin/serve-web` without changing behavior. `src/serve-web/bin.test.ts` must keep passing. Run `$janissary/scripts/run.mjs check-diff`.


* Run the `serve-web` launcher by name in a default-suite test, the way a web server tab starts it, so a lost shebang or executable bit fails a test.

Existing Issue: `src/serve-web/bin.test.ts` starts the launcher as `node bin/serve-web`, so the shebang and the committed executable bit that every web server tab depends on are checked only by the opt-in macOS Seatbelt test. Severity: 2/10

Existing Risk: 3/10 - A tool or checkout that drops the file's mode, or an edit to its first line, breaks every web server tab with `permission denied`, and the default suite stays green.

Proposal Risk: 1/10 - The default suite then runs the launcher by path through its shebang. It still cannot prove that the installed package's `bin` link resolves on a user's PATH.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "exercise bin/serve-web through its shebang in bin.test.ts". In `src/serve-web/bin.test.ts`, change `passes the usage line and status 2 through` to `spawn(BIN, [], …)` instead of `spawn(process.execPath, [BIN], …)`, keeping its `close` wait and its exact usage-line and status-2 assertions. Make sure the spawned environment's `PATH` starts with `path.dirname(process.execPath)` so `#!/usr/bin/env node` finds the running Node. Leave `starts the server, which serves a file on the port its startup line names` spawning through `process.execPath`, so one case still covers the server path independently of the launcher's mode. Verify by temporarily running `chmod -x bin/serve-web` and confirming that the usage case fails with `EACCES`, then restore the mode, and confirm `git diff --summary` shows no mode change.


* Report why the `serve-web` launcher failed when it cannot start the server, instead of exiting with no output.

Existing Issue: `bin/serve-web` handles a child `error` event, such as `npx` not on PATH, with `process.exit(1)` and prints nothing, while `product/specs/serve-web.md` says the stopped server's own output "states the reason". Severity: 2/10

Existing Risk: 3/10 - In a checkout with neither `dist/serve-web/` nor `node_modules/tsx`, a `serve web` tab opens and closes, and its transcript holds no line saying what failed.

Proposal Risk: 1/10 - The transcript names the failure. The `npx tsx` fallback still cannot run inside the sandbox, which stays a documented limitation.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "print one line when bin/serve-web cannot start its server". In `bin/serve-web`, change the `child.on('error', …)` handler to write one line to stderr before exiting 1, for example `serve-web: cannot start <command>: <error.message>`, where `<command>` is the program it tried (`process.execPath` or `npx`). Keep the exit status 1 and the existing `exit` handler unchanged. Add a case to `src/serve-web/bin.test.ts`, or a focused test that runs the launcher from a temporary copy of `bin/serve-web` with no `dist/` or `node_modules/` beside it and a `PATH` without `npx`. It should assert status 1 and the stderr line. If that layout is impractical, say so in the plan and verify by hand. Add the line to the failure list in `product/specs/serve-web.md`. The existing `bin.test.ts` cases must keep passing.


* Point the sandbox profile's structural tests at the profile spawns actually use, now that the precomputed profiles are unreachable.

Existing Issue: Every real install has `src/serve-web/` or `dist/serve-web/`, so `confinedHarnessSpawn` always builds `sandboxProfile(…, serveWebDirCount)` and never uses `SANDBOX_PROFILE` or `SANDBOX_PROFILE_OFFLINE`, yet the paren-balance, clause-shape, and secret-deny-ordering checks in `src/sandbox/index.test.ts` still test only those two constants. Severity: 3/10

Existing Risk: 3/10 - A malformed or misplaced line from `serveWebReadRules` with a nonzero count, such as an unbalanced paren or a read allow placed after the secret denies, passes every structural test and breaks or weakens every workspaced spawn on macOS.

Proposal Risk: 1/10 - The invariants are checked on the profile shape that runs. The precomputed fast path becomes either tested dead weight or gone, and either choice is now visible.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "run the sandbox profile structure tests over the profile confined spawns actually use". In `src/sandbox/index.test.ts`, change the `sandbox-profile constants` and `sandbox-profile GPU access` describes to iterate over `SANDBOX_PROFILE`, `SANDBOX_PROFILE_OFFLINE`, and `sandboxProfile(false, 0, 0, n)` and `sandboxProfile(true, 0, 0, n)`. Here `n` is `serveWebReads(janissaryRoot()).dirs.length` and also a fixed count such as `3`, so the serve-web rule lines from `src/sandbox/serve-web-reads.ts` are inside every paren-balance and ordering check. Add an assertion that each `SERVE_WEB_READ_<i>_L/R` and `SERVE_WEB_PACKAGE_JSON_L/R` clause appears before the read secret deny. Then decide whether the `SANDBOX_PROFILE` fast path in `confinedHarnessSpawn` (`src/sandbox/harness-spawn.ts`) should stay. If it is removed, keep the exported constants for the tests that still import them and simplify the conditional expectations in `src/sandbox/harness-spawn.test.ts` and `src/sandbox/browser/spawn.test.ts`. Update the sentence in `product/specs/sandbox.md` or the `installReadRule` comment that describes when the precomputed profiles are used. Run `$janissary/scripts/run.mjs check-diff`.


* Guard the install `bin/` that now heads every spawn's PATH, so a file added there cannot silently shadow a system command in every terminal.

Existing Issue: `withInstallBin` puts the whole install `bin/` first on the PATH of every spawn, confined or not, local or remote, so any executable file later committed to `bin/` with a common command's name takes precedence over the system's copy in every shell tab, harness, and agent, while nothing checks what `bin/` holds. Severity: 4/10

Existing Risk: 4/10 - A careless or malicious change that adds an executable such as `bin/git` or `bin/node` to the package hijacks that command for every process Janissary starts, including unconfined shell tabs, and no test or review signal names the effect.

Proposal Risk: 2/10 - A test fails whenever `bin/` gains an executable that is not a declared package `bin` entry. The settled decision to put the whole directory on PATH stays, so a declared entry with a colliding name would still need a reviewer to catch it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "pin the executables in the install bin/ that heads every spawn's PATH". Add a test, for example in `src/sandbox/environment.test.ts` beside `puts the install bin/ first on PATH, keeping the rest in order without repeating it`. It reads `package.json` `bin`, lists `path.join(janissaryRoot(), 'bin')`, and asserts that every file with any executable mode bit is the target of a declared `bin` entry. Today those are `janus.mjs` and `serve-web`, and the non-executable `read-log-since.mjs` and `server-log.mjs` are allowed. It also asserts that no declared entry's name collides with a short list of common system commands (`git`, `node`, `npm`, `npx`, `sh`, `bash`, `zsh`, `env`, `ls`, `python3`). Add one sentence to the PATH paragraph of `product/specs/sandbox.md` and to the comment on `withInstallBin` in `src/sandbox/environment.ts`, saying that the install's `bin/` must hold only the package's own declared executables because it shadows every later PATH entry. No change to `withInstallBin` itself.
