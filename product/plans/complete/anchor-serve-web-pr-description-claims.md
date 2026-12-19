# Anchor the serve web pull request description's claims to the code and tests that prove them

**Complexity: 1/10** — no production lines or files, 9 description requirements, no test scenarios (p=3.20)

## Goal

Pull request 2659's description states outcomes in its Behavior examples, Screenshots and How to verify sections without naming the code path or test assertion behind any of them, so a reviewer cannot tell which claims tests pin and which only a manual run shows. Three later repairs on the branch also changed behavior the description describes, so parts of it no longer match the code. This change edits the description only: each claim names the code and the test that prove it, claims only a manual run proves say so, and the paragraphs the repairs made stale are brought back in line with the branch.

## Requirements

1. Every line of the Behavior examples transcript names its proving code by path and its test by name. From the entry: "refusal lines to `SERVE_USAGE` in `src/plugins/serve/parse-argument.ts` and the `serve web refusals` tests".
2. Both Screenshots captions name the code and the test that pin what the picture shows, and say the picture itself is from a manual run.
3. Every Do/Expect step in How to verify carries a `Proved by:` line naming the code and test, or stating that only a manual run proves it. From the entry: "Steps only a manual run proves (curl, the OS browser, offline sandbox denial) say so explicitly."
4. The What section says a shell with no workspace never serves the project root itself or its `.janissary` state directory, as the caller's note requires ("a shell with no workspace now refuses to serve the project root or `.janissary`").
5. The What section says an out-of-range `--port` reaches python as typed but stores no port ("an out-of-range `--port` stores no port").
6. The What section's Detach paragraph says Detach pressed on a server tab's own row still parks the session, and a session that only server tabs hold is refused with a notice ("Detach from a serve tab's own row parks the session (server-only sessions are refused with a notice)").
7. The What section's label paragraph names the addressed remote launch, which the last repair also routed through `launchLabelCandidates`.
8. The transcript and How to verify each gain an example of the no-workspace root refusal and the out-of-range port, so the new behavior is checkable from the description.
9. Every other paragraph, and the title, stay exactly as written.

## Design decisions

- **Description only.** The entry says "Do not change any code for this entry". The only files committed are this plan and the drained backlog.
- **Anchor by path and test name, not line number.** Line numbers drift with the next commit; a test name is what a reviewer greps for. See Assumption 1.
- **A `Proved by:` line under each step.** It keeps the author's Do/Expect lines intact and puts the anchor where the reader of that step looks.
- **A bulleted anchor list after the transcript.** Comments inside the code block would crowd the transcript; a list keyed by transcript line keeps both readable.
- **Correct, do not restate, the stale paragraphs.** Each correction adds a clause to the existing sentence rather than rewriting the paragraph, so the author's wording survives.
- **Edit after the push.** The body is replaced with `gh pr edit --body-file` only once the plan commit is on the branch.

## Preserved behavior

None found. No code changes.

## Assumptions

1. The usage line is `src/plugins/serve/parse-argument.ts:3` `export const SERVE_USAGE = 'Usage: serve web [<path>] [--port <number>]';`, and the origin and path refusals are `src/plugins/serve/command.ts:59` `'serve web can only be run from a shell tab.'` and `:63` `` `Cannot serve ${parsed.path}: not a directory inside ${area.display}.` ``.
2. The no-workspace exclusion is `src/plugins/serve/check-path.ts:24` `function excludedFromRoot`, pinned by the `refuses %s, the project root or its state directory, for an origin with no workspace clone` test in `src/plugins/serve/activate.test.ts`.
3. An out-of-range port is dropped at `src/plugins/serve/command.ts:48` `...(isServePort(port) && { port })`, pinned by `stores no port for a --port outside 1 to 65535`.
4. Detach's early close and parking are `src/sessions/actions.ts:97` `function unrestorable`, `:106` `function parkLabel` and the refusal at `:128` `'cannot be detached — none of its tabs can be brought back by Attach; close them to end it.'`, pinned by the `runSessionAction detach` tests in `src/sessions/actions.test.ts`.
5. The stop notice is `src/plugins/serve/intents.ts:9` `function reportStopped`, pinned by `posts the stop notice once the server is no longer running, and only once`.
6. The copied state lasts `web/src/plugins/serve/ServeTabMeta.tsx:8` `const COPIED_MS = 1500;`, pinned by `copies the URL and reads Copied URL for a moment` in `web/src/plugins/serve/ServeTab.test.tsx`.
7. Closing a tab closes its terminal through `src/tab/cleanup.ts:13` `closeTabResources`, pinned by `closes every per-tab resource keyed by the tab label` in `src/tab/cleanup.test.ts`.

## Existing functionality

1. Earlier description-only fixes, such as `product/plans/complete/correct-the-connect-triggered-browser-pr-description.md:1` "Correct the connect-triggered browser pull request's description", set the pattern: commit the plan, push, then replace the body.

## Implementation steps

1. Write the revised body to `./temp/pr-body.md` from the live body, changing only the paragraphs and sections named in the Requirements. Build command: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).
2. Remove the entry from `product/backlog/pull-request.md`, restoring the master skeleton.
3. Commit and push, then apply the body with `gh pr edit --body-file ./temp/pr-body.md`.

## Tests

None. This changes no code. Each anchor is checked by grepping the named test or symbol on the branch before the body is applied.

## Out of scope

- Any code or test change, per the entry.
- The help page and specs, which already describe the current behavior.
- The title and the paragraphs no requirement names.

## Verification

Run `npm --silent run check:diff -- --quiet`. After the edit, read the body back with `gh pr view 2659 --json body` and confirm every named test and symbol exists on the branch.
