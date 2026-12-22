# Refile the stale tell-role grant counts in the user documentation

**Complexity: 1/10** — 0 production lines, 0 production files, 0 behavioral requirements; backlog and plan files only (p=1.58)

## Goal

The pull request's review recorded one entry in `product/backlog/pull-request.md`: the ACP agent and roles pages of the user documentation still say the built-in tell role grants thirty-four of the thirty-six native commands and omit `tts text` and `tts file` from tell's list, while the pull request makes it thirty-six of thirty-eight. That change belongs under `documentation/user-documentation/`, which `work-pull-request-issue.md` forbids a pull request repair to edit, because user and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan. This plan verifies the entry against the code, confirms the help pages and specs this task may edit are already correct, and refiles the documentation work as a ready item in `product/backlog/documentation.md` so the documentation task picks it up with the verified counts.

## Requirements

1. Remove the resolved entry from `product/backlog/pull-request.md` and, since it is the only one, restore the file to the exact master comment-and-heading skeleton ("When resolved, restore the exact empty backlog skeleton").
2. Append one ready item to `product/backlog/documentation.md` that names both stale pages, the verified count (thirty-six of thirty-eight, leaving out `tab` and `memory export`), the two commands to add to tell's list, and the evidence files ("append a ready item describing the documentation work to `product/backlog/documentation.md`, in that file's existing bullet style").
3. Leave `documentation/user-documentation/` and `documentation/developer-documentation/` unchanged ("A repair never edits `documentation/user-documentation/` or `documentation/developer-documentation/`").
4. Change no source, test, or config file ("Documentation-only fix: change no source, test, or config file").

## Design decisions

- Refile rather than edit the two pages, because the task's documentation scope rule and its Step 7 item 4 govern an entry asking for a change under `documentation/user-documentation/`; the caller's override relaxes only the complexity cutoff and keeps the task's scope safeguards (see Assumption 3).
- Make no help or spec edit, because `help/tell.md`, `help/roles.md`, `help/tts.md`, and `product/specs/roles.md` already state thirty-six of thirty-eight and list both tts commands (Assumption 4).
- Write the refiled item in the `* <slug> (N/10) — <finding>. Fix in <pages>, evidenced by <files>.` shape the file's past ready items used, with slug `roles`, the spec the pages describe.
- Insert the item under `## ready`, which is currently empty, keeping one blank line before `## development`.

## Preserved behavior

None found. The change touches only backlog and plan files.

## Assumptions

1. `src/plugins/roles/shared.ts:3` `NATIVE_ACP_COMMANDS` lists thirty-eight entries, including `'tts text'` and `'tts file'` at lines 29 and 30.
2. `src/plugins/roles/default-roles.ts:54` `name: 'tell'` grants thirty-six commands in `commands:` (lines 61 to 68), every entry of `NATIVE_ACP_COMMANDS` except `'tab'` and `'memory export'`, and includes `'tts text', 'tts file'` at line 66.
3. `ai/tasks/feature/work-pull-request-issue.md` Step 7 item 4: "If the resolved entry asks for a change under `documentation/user-documentation/` or `documentation/developer-documentation/`, do not implement that part of it."
4. `help/tell.md:26` reads "The native vocabulary has thirty-eight commands, and the built-in `tell` role grants thirty-six of them", `help/roles.md:17` names "`tts text` and `tts file`", and `product/specs/roles.md:70` reads "(thirty-six of the thirty-eight)".
5. The stale text is `documentation/user-documentation/tab-types/roles.md:30` "The built-in tell role grants thirty-four of the thirty-six native commands" and `documentation/user-documentation/advanced-agents/acp-agent.md:54` "tell grants thirty-four of the thirty-six native commands"; a search of `documentation/` for `thirty-four`, `thirty-six`, and `tts text` found no other stale count or tell list.

## Existing functionality

1. The empty skeleton of `product/backlog/pull-request.md` given in `ai/tasks/feature/work-pull-request-issue.md` Step 7, "`# pull-request`" under its leading comment, is reused verbatim.
2. Past ready items in `product/backlog/documentation.md`, such as the removed "`* websocket-rpc (3/10) — 15 correct, 2 missing ...`" bullet in commit `20caaa7cb`, give the bullet shape to reuse.

## Implementation steps

1. Rewrite `product/backlog/pull-request.md` to the empty skeleton. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the `roles` ready item under `## ready` in `product/backlog/documentation.md`, leaving every other line unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes: no tests are added. The documents are verified by reading them.

## Out of scope

- Editing `documentation/user-documentation/tab-types/roles.md` and `documentation/user-documentation/advanced-agents/acp-agent.md`, which the refiled item hands to `update-documentation.md`.
- Running `npm run docs:build`, since no documentation page changes.
- The pull request description, which the entry does not name.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `product/backlog/pull-request.md` and confirm it matches the skeleton byte for byte, read `product/backlog/documentation.md` and confirm the new item sits under `## ready` with the counts thirty-six of thirty-eight and both page paths, and run `git diff --stat` to confirm nothing under `documentation/`, `src/`, `web/`, or any config file changed. A remaining entry in the pull request backlog, a count other than thirty-six of thirty-eight, or a changed documentation page shows the work is incomplete.
