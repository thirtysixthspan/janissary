# Lint the src/serve-web/ import boundary to node: built-ins and siblings

**Complexity: 4/10** — 10 requirements, 6 test scenarios, ~20 added lines across 2 files (p=5.14)

## Goal

The web server behind `serve web` tabs runs inside the macOS sandbox from a workspaced shell, and the sandbox carves in only `dist/serve-web/`, `src/serve-web/`, the checkout's `tsx` closure, and the install's `package.json`. One import from elsewhere in `src/`, or from a package, compiles and passes the default test suite, then breaks every workspaced web server tab at startup. Today only a comment in `src/serve-web/target.ts` states the rule, and only the opt-in Seatbelt test would catch a breach. This change makes lint reject such an import as soon as it is written.

## Requirements

1. Lint reports a static import in a non-test `src/serve-web/` module whose specifier leaves the directory through `../` ("reject any relative specifier leaving the directory (`../*`)").
2. Lint reports a static import in a non-test `src/serve-web/` module whose specifier names a package ("and any bare package specifier").
3. The report's message says the sandbox carves in only `dist/serve-web/`, `src/serve-web/`, and the tsx closure, and points at `src/sandbox/serve-web-reads.ts` ("with a message saying the sandbox carves in only …").
4. Lint accepts `node:` specifiers in those modules ("Keep `node:` specifiers allowed").
5. Lint accepts `./` sibling specifiers in those modules.
6. `src/serve-web/**/*.test.ts` files stay exempt, so `log.test.ts` may keep importing `../plugins/serve/shared.js` ("Tests … stay exempt because they never run in the sandbox").
7. Every current non-test module in `src/serve-web/` passes lint unchanged.
8. A new test pins one rejected case per requirement 1 and 2 and one allowed case per requirements 4, 5 and 6, so a pattern that stops matching fails a test instead of disabling the rule silently.
9. The comment on `insideRoot` in `src/serve-web/target.ts` is shortened to point at the rule.
10. `product/specs/sandbox.md` states the boundary in one sentence in its `serve-web` carve-in paragraph.

## Design decisions

- Add a new flat-config block in `eslint.config.mjs` with `files: ['src/serve-web/**/*.ts']` and `ignores: ['src/serve-web/**/*.test.ts']`, placed after `...pluginBoundaries`. Flat config replaces a rule's options with the last matching block's, so a block placed earlier would be overridden by the `src/**/*.ts` core block in `eslint.plugin-boundaries.mjs` (see Assumption 2). Overriding that core block for these files loses nothing, because its target (`plugins/*/activate.js`) is always outside `src/serve-web/` and the new rule rejects it already.
- Express the rule as one `no-restricted-imports` pattern with a `regex` that matches every specifier not starting with `node:` or `./`, plus any specifier containing a `..` segment. That covers `../x.js`, `./../x.js`, bare packages, scoped packages, unprefixed built-ins such as `path`, and absolute paths. Unprefixed built-ins are rejected on purpose, because the stated rule is "`node:` built-ins", and every current module already uses the prefix.
- Type-only imports are rejected too. The stated boundary is absolute, and the `../plugins/serve/shared.js` import that tests use is the kind of reach this rule exists to stop in production modules.
- Dynamic `import()` is not covered, because `no-restricted-imports` inspects only static declarations. The entry's proposal accepts this risk.
- Put the regression test in a new `src/eslint-serve-web-boundary.test.ts` that uses the `ESLint.lintText` technique from `src/eslint-plugin-boundaries.test.ts`. That file's header limits it to the plugin architecture blocks of `eslint.plugin-boundaries.mjs`, and the new block lives in `eslint.config.mjs`.
- Lint the synthetic sources against real file paths (`src/serve-web/target.ts`, `src/serve-web/log.test.ts`), because the type-aware block's project service needs a file that is in the TypeScript project.

## Preserved behavior

1. The plugin import boundaries keep rejecting and allowing what they do today. A new block that changed rule resolution for other `src/` files would break this. Pinned by `src/eslint-plugin-boundaries.test.ts` `rejects a core server module importing plugin behavior`.
2. `src/serve-web/` keeps logging python's line shape through the tests that import `../plugins/serve/shared.js`. An over-broad `files` glob that caught tests would fail lint on this file. Pinned by `src/serve-web/log.test.ts` keeping its import and passing.

## Assumptions

1. Non-test `src/serve-web/` modules import only `node:` specifiers and `./` siblings today, for example `src/serve-web/handler.ts:5` `import { contentType } from './content-type.js';` and `src/serve-web/run.ts:2` `import { createServer, type Server } from 'node:http';`.
2. `eslint.plugin-boundaries.mjs:77` sets `no-restricted-imports` for `files: ['src/**/*.ts', 'src/**/*.tsx']`, and `eslint.config.mjs` spreads `...pluginBoundaries` after the import-extension blocks, so only a block after that spread decides the rule's options for `src/serve-web/` files.
3. `src/sandbox/serve-web-reads.ts:5` documents the carve-ins: "the compiled server in `dist/serve-web/`, the source in `src/serve-web/` with the checkout's `tsx` closure … and the install's `package.json`".
4. `src/serve-web/target.ts:21` holds the comment "The containment rule of `src/path-containment.ts`, kept here rather than imported".

## Existing functionality

1. `eslint.plugin-boundaries.mjs:34` uses `no-restricted-imports` with `patterns: [{ regex, message }]`, the shape the new block reuses.
2. `src/eslint-plugin-boundaries.test.ts:22` `boundaryMessages` lints synthetic source at a given path and filters to rules ending `no-restricted-imports`. The new test copies this technique, including the `beforeAll` warm-up for ESLint's cold config load.

## Implementation steps

1. In `eslint.config.mjs`, after `...pluginBoundaries`, add the `src/serve-web/` block described in Design decisions, with a short comment naming the sandbox carve-ins and `src/sandbox/serve-web-reads.ts`. Confirm `npx eslint src/serve-web` reports nothing. Then add a temporary `import { containedAbsolute } from '../path-containment.js'` to `src/serve-web/target.ts`, confirm lint reports it with the new message, and revert it. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `src/eslint-serve-web-boundary.test.ts` with the cases listed under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Shorten the `insideRoot` comment in `src/serve-web/target.ts` so it names the copied rule and points at the lint block in `eslint.config.mjs`. Add one sentence to the `serve-web` carve-in paragraph of `product/specs/sandbox.md` saying that the server's own modules import only Node's built-ins and each other, and lint rejects any other import there. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

New file `src/eslint-serve-web-boundary.test.ts`:

- Rejects `../path-containment.js` in `src/serve-web/target.ts`, with the message naming the carve-ins (Requirements 1, 3).
- Rejects `./../path-containment.js` in `src/serve-web/target.ts` (Requirement 1).
- Rejects the bare package `tsx` and the scoped package `@eslint/js` in `src/serve-web/target.ts` (Requirement 2).
- Rejects the unprefixed built-in `path` in `src/serve-web/target.ts`, per the decision to allow only `node:` specifiers.
- Allows `node:path` and `./pages.js` in `src/serve-web/target.ts` (Requirements 4, 5).
- Allows `../plugins/serve/shared.js` in `src/serve-web/log.test.ts` (Requirement 6).

Requirement 7 is verified by lint over the unchanged modules in the diff check. Requirements 9 and 10 are prose and verified by reading.

## Out of scope

- Dynamic `import()` and packages pulled in outside lint's view.
- Linting the extension-free `bin/serve-web` launcher, a separate backlog entry.
- Adding `src/serve-web/` to the `AGENTS.md` project structure, a separate backlog entry.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then add `import { containedAbsolute } from '../path-containment.js';` to `src/serve-web/target.ts` and run `npx eslint src/serve-web/target.ts`. It must report `no-restricted-imports` with the carve-in message. A clean run means the block is overridden or the pattern misses. Revert the line and confirm `git diff src/serve-web/target.ts` shows only the comment change.
