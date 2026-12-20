# Anchor the serve-web pull request description's examples, screenshots, and verification steps to code and tests

**Complexity: 1/10** — description edit only: no production lines or files, 11 requirements (p=3.33)

## Goal

The description of pull request #2664 states outcomes in its Behavior examples transcripts, its three screenshot captions, and the Expect lines under How to verify, but none of them says which code produces the outcome or which test pins it. A reviewer has to search for each one, and a later change to a log line or an error page can leave the description wrong with nothing pointing at what moved. This change edits only the description, so that each of those claims names the function that produces it and the test that asserts it. No code, test, or spec changes.

## Requirements

1. Each Behavior examples block names the code and tests behind its lines. From the entry: "each Behavior examples block ... names the function or test that produces or pins it".
2. The startup line is anchored to `startupLine` in `src/serve-web/log.ts` and `defaults to a system-assigned port and names it in the startup line` in `src/serve-web/run.test.ts`. From the entry.
3. The usage, not-a-directory, above-65535, and `EADDRINUSE` lines are anchored to `run` in `src/serve-web/run.ts` and their `run.test.ts` cases. From the entry.
4. The `301` with `Location` is anchored to `redirectToDirectory` in `src/serve-web/handler.ts` and `redirects a directory without its trailing slash, keeping the query`. From the entry.
5. The listing is anchored to `listingPage` in `src/serve-web/pages.ts` and `listingEntries` in `src/serve-web/target.ts`. From the entry.
6. The dot-name and symbolic-link `404`s are anchored to `translatePath` and `resolveTarget` and the `refusals` cases in `src/serve-web/handler.test.ts`. From the entry.
7. The `501` is anchored to `handle` in `src/serve-web/handler.ts`. From the entry.
8. The stop notice is anchored to the preserved `src/plugins/serve/close-on-exit.test.ts` case. From the entry.
9. Each of the three screenshots keeps its image, pinned to commit `d2b71ff9`, and gains a line naming its proof. From the caller: "Keep the description's existing screenshots (pinned to commit d2b71ff9)" and the entry: "each Screenshots caption".
10. Each Expect line under How to verify names the function or test behind it. From the entry: "each Expect line in How to verify".
11. The description's other paragraphs stay exactly as written. From the task's rule against changing unrelated description text.

## Design decisions

- Anchor every claim to a test name that exists on the branch at `99538026`, checked by reading each test file, not to the names the entry proposes when they differ. The `.env` and symbolic-link refusals also name the `resolveTarget` containment cases in `src/serve-web/target.test.ts` and the raw-target `..` case, `keeps a path with .. inside the served directory`, because the caller noted those repairs.
- Put each screenshot's anchor on a separate line under the image instead of in its alt text, so the image markup stays as it is.
- Put each block's anchors in a short list under the code block, not inside it, so the transcripts still read as transcripts.
- Say plainly that the "Before" transcript is python's old behavior, which no test on the branch exercises, instead of naming a test that does not cover it.
- For steps whose outcome is in the client, name the client tests: `ServeTabMeta` in `web/src/plugins/serve/ServeTab.test.tsx` for the URL row and workspace mark, and `scanReportedPort` in `web/src/plugins/serve/scan-port.test.ts` for port detection.
- For the built install, step 12, name `bin/serve-web`'s `dist/serve-web/main.js` branch and say that `src/serve-web/bin.test.ts` runs whichever copy the checkout has, so the built path is checked by hand rather than by a test.
- Name the Seatbelt test's two cases, including the rewritten `serves no file from a directory outside its carve-ins`, in the closing paragraph of How to verify.
- Leave out change-set statistics and commit SHAs, apart from the existing pinned screenshot URLs.

## Preserved behavior

None found. The change edits only the pull request description, with no code behavior to preserve.

## Assumptions

1. The startup line comes from `src/serve-web/log.ts:44` `export function startupLine(port: number): string` and is asserted in `src/serve-web/run.test.ts:64` `defaults to a system-assigned port and names it in the startup line`.
2. The failure lines come from `src/serve-web/run.ts:34` `export async function run(argv: string[], io: RunIo)`, with `USAGE` and `listenFailure`, and are asserted in `src/serve-web/run.test.ts:28`, `:35`, `:46`, and `:53`.
3. The redirect is `src/serve-web/handler.ts:84` `function redirectToDirectory(exchange: Exchange)`, asserted in `src/serve-web/handler.test.ts:86`.
4. The `501` comes from `src/serve-web/handler.ts` `async function handle(exchange: Exchange, root: string)` and `sendError(exchange, 501, \`Unsupported method ('${method}')\`)`, asserted in `src/serve-web/handler.test.ts:149` `answers POST with 501 and the unsupported-method message, logged`.
5. The error line is logged before the request line because `sendError` calls `log(exchange, errorMessage(status, message))` before `sendHead` (`src/serve-web/handler.ts:46`), asserted in `src/serve-web/handler.test.ts:136` `answers a missing path with python's 404 page and logs the error line first`.
6. A symbolic link is refused by `entryKind`'s `lstat` within `resolveTarget` (`src/serve-web/target.ts:29`), and a dot-name by `translatePath`'s `refused` rule (`src/serve-web/translate-path.ts:47`), asserted in the `refusals` cases at `src/serve-web/handler.test.ts:181`.
7. The stop notice `Web server "${label}" stopped.` is asserted in `src/plugins/serve/close-on-exit.test.ts:85` and `src/plugins/serve/activate.test.ts:338`.

## Existing functionality

1. The pull request body read with `gh pr view <url> --json body` and replaced with `gh pr edit <url> --body-file`, the mechanism Step 8 of `ai/tasks/feature/work-pull-request-issue.md` prescribes.

## Implementation steps

1. After the branch is pushed, read the current body, add the anchors under each Behavior examples block, under each screenshot, and to each Expect line and the closing paragraph of How to verify, write the result to `./temp/pr-body.md`, and apply it with `gh pr edit`. Build: `$janissary/scripts/run.mjs check-diff`, which is unaffected because no code changes. Example of an anchored Expect line: `Expect: ... address already in use (EADDRINUSE).` followed by `Proof: listenFailure in run (src/serve-web/run.ts); prints one line and exits 1 when the port is held (src/serve-web/run.test.ts) ...`.

## Tests

Documentation-only plan: no test changes. Check each anchor by reading the named function and test on the branch. Every test name quoted in the description must appear verbatim in its file.

## Out of scope

- Any change to code, tests, specs, help, or the description's What section and title.
- Retaking screenshots.
- The other entries in `product/backlog/pull-request.md`. This entry is the last one.

## Verification

Run `npm --silent run check:diff -- --quiet`. After the edit, read the body back with `gh pr view` and confirm three things: the screenshot URLs still point at `d2b71ff9`, the What section matches its earlier text byte for byte, and every quoted test name can be found with `grep -F` in the file it names.
