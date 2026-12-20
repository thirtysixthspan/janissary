# Describe the serve-web review repairs in the pull request description

**Complexity: 1/10** — description edit only: no production lines or files, 12 requirements (p=3.39)

## Goal

The What section of pull request #2664 still describes only the first commit. The review repairs since then added user-visible lines, a containment check, lint rules, guard tests, project-structure entries, a spec edit, and a remote protocol bump, and the description mentions none of them. A reader who takes the description's list of failure lines and refusals as complete would treat these additions as unintended and could miss the security-relevant guards. This change edits only the description so it covers them. No code, test, or spec changes.

## Requirements

1. The server paragraph says that an error after listening is logged as `- - - [dd/Mon/yyyy hh:mm:ss] Server error: <reason> (<code>)` and the server keeps serving, naming `run` in `src/serve-web/run.ts` and `logs a server error raised after listening and keeps serving` in `src/serve-web/run.test.ts`. From the entry.
2. The server paragraph says that `resolveTarget` in `src/serve-web/target.ts` refuses any joined path outside the served directory with the `root + sep` rule, pinned by the `resolveTarget` cases in `src/serve-web/target.test.ts`. From the entry.
3. The launcher paragraph says that a server program the launcher cannot start prints `serve-web: cannot start <program>: <reason>` to stderr and exits 1, pinned by `reports the program it could not start and exits 1` in `src/serve-web/bin.test.ts`. From the entry.
4. A guards paragraph names the `src/serve-web/` import boundary in `eslint.config.mjs`, pinned by `src/eslint-serve-web-boundary.test.ts`. From the entry.
5. The guards paragraph says the same config lints `bin/serve-web`, pinned by `src/eslint-bin-launcher.test.ts`. From the entry.
6. The guards paragraph names the `install bin/` cases in `src/sandbox/environment.test.ts`, which pin that directory to the declared package `bin` entries. From the entry.
7. The guards paragraph names the profile structure checks that now run over the built serve-web profiles, including `places each serve-web read once, after the $HOME deny and before the read secret deny` in `src/sandbox/index.test.ts`. From the caller: "checks that the review repairs added".
8. The description says `AGENTS.md` names `src/serve-web/` and `bin/serve-web`. From the entry.
9. The remote paragraph says `REMOTE_PROTOCOL_VERSION` moves from 54 to 55 with no frame changing shape, so a host predating serve-web is refused at the handshake, pinned by `is 55` and `refuses a version 54 handshake, whose host predates serve-web` in `src/remote/protocol.test.ts`, replacing the claim that "the spawn protocol is unchanged". From the caller: "Also cover the repair just pushed: REMOTE_PROTOCOL_VERSION moved from 54 to 55".
10. The "Specs updated" list adds `product/specs/testing.md` and `product/specs/remote-server.md`. From the entry and the caller.
11. The three screenshots keep their images pinned to commit `d2b71ff9` and their proof lines. From the caller: "Keep the description's existing screenshots (pinned to commit d2b71ff9)".
12. Every other paragraph stays exactly as written. From the task's rule against changing unrelated description text.

## Design decisions

- Place each new sentence beside the claim it extends: the post-listen line after "Failures before listening", the containment check after the symbolic-link and dot-name departures, the launcher line in the launcher paragraph, and the protocol change in place of the "spawn protocol is unchanged" clause.
- Put the lint rules, guard tests, profile structure checks, and `AGENTS.md` entries in one new paragraph before "Specs updated", since they are checks rather than behavior.
- Quote every test name verbatim from the branch, and name the file alone for the `it.each` lint boundary cases, whose names are templates.
- Leave out change-set statistics and commit SHAs, apart from the existing pinned screenshot URLs.

## Preserved behavior

None found. The change edits only the pull request description, with no code behavior to preserve.

## Assumptions

1. The post-listen line comes from `src/serve-web/run.ts:67` `io.write(logLine('-', \`Server error: ${errorReason(error)}\`, new Date()))` after `server.off('error', onListenError)` at `:65`, asserted at `src/serve-web/run.test.ts:74`.
2. Containment is `src/serve-web/target.ts:23` `function insideRoot(root: string, candidate: string)`, called from `resolveTarget` at `:34`, asserted by the four cases at `src/serve-web/target.test.ts:25-37`.
3. The launcher line is `bin/serve-web:33` `console.error(\`serve-web: cannot start ${command}: ${error.message}\`)`, asserted at `src/serve-web/bin.test.ts:56`.
4. The import boundary is the `files: ['src/serve-web/**/*.ts']` block at `eslint.config.mjs:189`, and the launcher lint is `files: ['**/*.mjs', '**/*.cjs', 'bin/serve-web']` at `eslint.config.mjs:210`.
5. The install `bin/` guards are `describe('install bin/'` at `src/sandbox/environment.test.ts:140`.
6. The profile placement check is at `src/sandbox/index.test.ts:181`.
7. The protocol is `export const REMOTE_PROTOCOL_VERSION = 55;` in `src/remote/protocol.ts`, asserted at `src/remote/protocol.test.ts:1594` and `:1598`.
8. `product/specs/testing.md` gained the "Extension-free launcher lint" section, and `product/specs/remote-server.md` gained the protocol version 55 paragraph.

## Existing functionality

1. The pull request body read with `gh pr view <url> --json body` and replaced with `gh pr edit <url> --body-file`, the mechanism Step 8 of `ai/tasks/feature/work-pull-request-issue.md` prescribes.

## Implementation steps

1. After the branch is pushed, read the current body, insert the sentences and paragraph above, extend the "Specs updated" list, write the result to `./temp/pr-body.md`, and apply it with `gh pr edit`. Build: `$janissary/scripts/run.mjs check-diff`, which is unaffected because no code changes.

## Tests

Documentation-only plan: no test changes. Check each claim by reading the named function and test on the branch. Every test name quoted in the description must appear verbatim in its file.

## Out of scope

- Any change to code, tests, specs, help, the title, the Behavior examples, the screenshots, or How to verify.
- Retaking screenshots.

## Verification

Run `npm --silent run check:diff -- --quiet`. After the edit, read the body back with `gh pr view` and confirm that the screenshot URLs still point at `d2b71ff9`, that the only changed paragraphs are those named above, and that every newly quoted test name is found with `grep -F` in the file it names.
