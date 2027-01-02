# Repository Guide for Coding Agents

`AGENTS.md` is the canonical instruction file for coding agents in this repository. `CLAUDE.md` is a compatibility include for Claude Code and must remain a one-line `@AGENTS.md` reference. Keep shared instructions here rather than allowing the two files to drift.

## Guidelines

Read each guideline below before starting work matching its trigger, and also before planning, reviewing, researching, or debugging work that mentions its topic or may affect its area, even if no file there will be edited. When in doubt, read it. Once read, a guideline is binding. Follow links from a guideline you open to related guidelines.

| Guideline | Read when |
| --- | --- |
| [Architecture principles](ai/guidelines/architecture-principles.md) | Always, before any code change or any plan or review that may change code |
| [Code guidelines](ai/guidelines/code-guidelines.md) | Always, before any code change or any plan or review that may change code |
| [Imports and barrel files](ai/guidelines/imports-and-barrel-files.md) | Adding, moving, or reviewing an import, or restructuring modules |
| [Client-server communication](ai/guidelines/client-server-communication.md) | Adding or changing a client RPC method or its params or result |
| [React code organization](ai/guidelines/react-code-organization.md) | Working on the web UI in `web/src/` or its build and configuration |
| [Plugin guidance](ai/guidelines/plugins.md), [tab plugins](ai/guidelines/plugins-tabs.md) | Working on plugins or plugin APIs in `src/plugins/` or `web/src/plugins/` |
| [Testing practices](ai/guidelines/testing-practices.md) | Writing, running, planning, reviewing, or debugging tests or other verification |
| [Test standards](ai/guidelines/test-standards.md) | Writing, changing, planning, or reviewing tests |
| [Package updates](ai/guidelines/package.md) | Installing, updating, removing, replacing, auditing, or researching a dependency, or changing `package.json` or a lockfile |
| [Running scripts](ai/guidelines/running-scripts.md), [shortcuts](ai/guidelines/shortcuts.md) | Running any script, resolving a `$`-path, or meeting a script invocation in a task or document |
| [Asking the user questions](ai/guidelines/asking-the-user-questions.md) | About to ask the user, or a decision or clarification from the user may be needed |
| [Conventional Commits](ai/guidelines/conventional-commits.md), [PR automation](ai/guidelines/pull-request-automation.md) | Committing, pushing, or opening, updating, reviewing, or merging a PR |
| [Plan template](ai/guidelines/plan-template.md), [product management](ai/guidelines/product-management.md) | Writing, revising, or reviewing a plan, task, or backlog item, or touching `product/plans/` or `product/backlog/` |
| [Backlog entries](ai/guidelines/backlog.md) | Writing, updating, reading, or integrating an entry in `product/backlog/` |
| [Task modules](ai/guidelines/task-modules.md) | Creating, editing, moving, or reorganizing a task file under `ai/tasks/`, or citing a task module's file from elsewhere |
| [Harness delegation](ai/guidelines/harness-delegation.md) | Delegating to a child agent, checking on one, or reviewing delegated work |
| [Sandboxed browser](ai/guidelines/sandbox-e2e-browser.md) | Using, driving, or debugging the attached `-b` browser or browser tests |
| [Shared memory](ai/guidelines/shared-memory.md) | Using, searching, recording, or considering a memory note |
| [Documentation](ai/guidelines/documentation.md), [user docs](ai/guidelines/user-documentation.md), [developer docs](ai/guidelines/developer-documentation.md), [human writing](ai/guidelines/human-writing-guidelines.md) | Writing, editing, or reviewing documentation or help text, matched by audience |
| [Documenting a feature](ai/guidelines/documenting-a-feature.md) | Writing, restructuring, or reviewing the page that introduces a major product feature, its landing page section, or scripting its demo video |
| [Readable summaries](ai/guidelines/strategies-for-readable-summaries.md) | Writing or editing a summary, report, or PR description |

## Project structure

- `src/` — Server (Node.js, CLI, terminal UI); tests colocated as `src/**/*.test.ts` (vitest project `server`)
- `src/plugins/` — Bundled tab-plugin manifests, shared contracts, lazy server activations, and host infrastructure
- `src/serve-web/` — The dependency-free Node HTTP server that `bin/serve-web` runs, compiled to `dist/serve-web/`; it imports only `node:` built-ins and its own siblings, as lint enforces, because the sandbox carves in only this server's files (`src/sandbox/serve-web-reads.ts`)
- `src/protocol-schemas/` — One Zod schema per client method's params and, for a method that returns a value, one for its result beside them; each is both the server's check and the source of the wire type; browser code imports it with `import type` only
- `web/src/` — Web UI (React, Vite); tests colocated as `web/src/**/*.test.ts(x)` (vitest project `client`)
- `web/src/plugins/` — Lazy client entries and React bodies for bundled tab plugins
- `bin/janus.mjs` — CLI entry point (`janus`)
- `bin/serve-web` — the web server behind `serve web` tabs, a package `bin` entry (`serve-web`); the install's `bin/` is put first on the PATH of every spawn
- `product/` — plans, specs, and backlogs for product work (see below)
- `product/specs/` — functional specs, one file per feature; when a change alters behavior, update the matching spec
- `product/plans/` — implementation plans by status (see [Plan storage](ai/guidelines/product-management.md#plan-storage))
- `product/backlog/` — prioritized bugs, chores, documentation work, features, issues, and technical debt
- `ai/` — agent workflow playbooks (`ai/tasks/**/*.md`, some with their own scripts and colocated `*.test.mjs` tests, also shipped under `$janissary/ai/tasks/`; see [`$janissary`](ai/guidelines/shortcuts.md#janissary)), binding guidelines (`ai/guidelines/`), and personas (`ai/personas/`)
- `documentation/` — VitePress docs site (`npm run docs:dev` / `npm run docs:build`), with user and contributor sections
- `scripts/` — checked-in maintenance scripts and their `scripts/**/*.test.mjs` tests; invoke scripts through `$janissary/scripts/run.mjs` (see [Running scripts](ai/guidelines/running-scripts.md#running-scripts))
- `profiles/` — harness profiles (see `product/specs/profiles.md`)
- `skills/` — project-provided agent skills
- `security/` — `known-malicious-packages.json`, the supply-chain blocklist (see [Package updates](ai/guidelines/package.md#package-updates))
- `.codex/` and `.claude/` — agent configuration and scoped command permissions, copied by `janus init`
- `.github/` — issue, pull-request, and contribution templates
- `chrome-extension/` — the optional browser integration
- `fta/` — FTA code-quality baselines (regenerate with `npm run quality:snapshot`)
- `temp/` — scratch space for captured command output; gitignored
- `demos/` — git-ignored local shallow clone of the demo repository; no demo file is stored in this repository
