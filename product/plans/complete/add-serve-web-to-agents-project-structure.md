# Name the serve-web executable and its server directory in the AGENTS.md project structure

**Complexity: 1/10** — documentation only: 0 production lines or files, 2 requirements (p=2.35)

## Goal

This pull request adds a second shipped executable, `bin/serve-web`, and a top-level server directory, `src/serve-web/`, with its own build output and sandbox constraints. The `AGENTS.md` project structure still names `bin/janus.mjs` as the only entry point and says nothing about either. [Architecture principles](../../../ai/guidelines/architecture-principles.md) §10 says to update "the `AGENTS.md` project structure in the same change as the architecture". This plan adds both entries, so an agent reading the structure learns that `bin/` holds a package executable that heads every spawn's PATH and that `src/serve-web/` must stay self-contained.

## Requirements

1. The `AGENTS.md` "Project structure" list has an entry for `bin/serve-web` beside `bin/janus.mjs`. The entry says it is the web server behind `serve web` tabs and a package `bin` entry, and that the install's `bin/` comes first on every spawn's PATH. Source: the backlog entry asks for "a line for `bin/serve-web`: the web server behind `serve web` tabs, a package `bin` entry, with the install's `bin/` put first on every spawn's PATH."
2. The list has an entry for `src/serve-web/`. The entry says it is the dependency-free Node HTTP server that the launcher runs, that it compiles to `dist/serve-web/`, and that it imports only `node:` built-ins and its siblings because of the sandbox carve-ins in `src/sandbox/serve-web-reads.ts`. Source: the backlog entry asks for "a line for `src/serve-web/`: the dependency-free Node HTTP server it runs, compiled to `dist/serve-web/`, which imports only `node:` built-ins and its siblings because of the sandbox carve-ins".

## Design decisions

- Put the `src/serve-web/` entry right after the `src/plugins/` entry, so the `src/` subdirectories stay together. Put `bin/serve-web` right after `bin/janus.mjs`, as the entry proposes.
- Mention the lint rule that enforces the import restriction. An agent then knows a stray import fails lint and is not caught only in review (Assumption 4).
- Keep `CLAUDE.md` as the one-line `@AGENTS.md` include, as `AGENTS.md` requires.

## Preserved behavior

None found

## Assumptions

1. `package.json:7` declares `"serve-web": "./bin/serve-web"` as a package `bin` entry.
2. `src/sandbox/environment.ts:137` `withInstallBin` returns `[bin, ...rest].join(':')`, with `bin` set to the install's `bin/`. This puts that directory first on PATH.
3. `tsconfig.json:10-11` sets `"rootDir": "src"` and `"outDir": "dist"`, so `src/serve-web/` compiles to `dist/serve-web/`. `bin/serve-web` runs `dist/serve-web/main.js` and falls back to `tsx` over `src/serve-web/main.ts`.
4. `eslint.config.mjs:189-195` limits non-test `src/serve-web/**/*.ts` with the message "src/serve-web/ may import only node: built-ins and its own siblings". The non-test files there import nothing outside the directory.

## Existing functionality

1. `AGENTS.md:34` `` `bin/janus.mjs` — CLI entry point (`janus`) `` is the entry format to match.

## Implementation steps

1. In `AGENTS.md` under "Project structure", add the `src/serve-web/` entry after the `src/plugins/` line. Add the `bin/serve-web` entry after the `bin/janus.mjs` line. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This plan changes documentation only and no code, so it adds no tests. Verify it by reading the edited document.

## Out of scope

- Changes to user or developer documentation under `documentation/`.
- The other backlog entries for this pull request, such as guarding the install `bin/` contents.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `AGENTS.md` under "Project structure" and check four things: both new entries are present, they match `package.json` `bin`, they match `withInstallBin`, and they match the `src/serve-web/` lint restriction. Also confirm that `CLAUDE.md` is still exactly `@AGENTS.md`. The edit is incomplete if either path is missing or if an entry contradicts the code it describes.
