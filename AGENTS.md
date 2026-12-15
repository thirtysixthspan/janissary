# Repository Guide for Coding Agents

`AGENTS.md` is the canonical instruction file for coding agents in this repository. `CLAUDE.md` is a compatibility include for Claude Code and must remain a one-line `@AGENTS.md` reference. Keep shared instructions here rather than allowing the two files to drift.

## Guidelines

Before starting work, read every file in [`ai/guidelines/`](ai/guidelines/) — it holds the project's architecture principles, code guidelines, plugin architecture guidance, PR automation, package updates, path shortcuts, asking the user questions, running scripts, product management, and writing/summary conventions. Treat all of it as binding.

## Project structure

- `src/` — Server (Node.js, CLI, terminal UI); tests colocated as `src/**/*.test.ts` (vitest project `server`)
- `src/plugins/` — Bundled tab-plugin manifests, shared contracts, lazy server activations, and host infrastructure
- `web/src/` — Web UI (React, Vite); tests colocated as `web/src/**/*.test.ts(x)` (vitest project `client`)
- `web/src/plugins/` — Lazy client entries and React bodies for bundled tab plugins
- `bin/janus.mjs` — CLI entry point (`janus`)
- `product/` — plans, specs, and backlogs for product work (see below)
- `product/specs/` — functional specs, one file per feature; when a change alters behavior, update the matching spec
- `product/plans/` — implementation plans by status (see [Plan storage](ai/guidelines/product-management.md#plan-storage))
- `product/backlog/` — prioritized bugs, chores, documentation work, features, issues, and technical debt
- `ai/` — agent workflow playbooks (`ai/tasks/**/*.md`, also shipped under `$janissary/ai/tasks/`; see [`$janissary`](ai/guidelines/shortcuts.md#janissary)), binding guidelines (`ai/guidelines/`), and personas (`ai/personas/`)
- `documentation/` — VitePress docs site (`npm run docs:dev` / `npm run docs:build`), with user and contributor sections
- `scripts/` — checked-in maintenance scripts and their `scripts/**/*.test.mjs` tests; invoke scripts through `$janissary/scripts/run.mjs` (see [Running scripts](ai/guidelines/running-scripts.md#running-scripts))
- `profiles/` — harness profiles (see `product/specs/profiles.md`)
- `skills/` — project-provided agent skills
- `security/` — `known-malicious-packages.json`, the supply-chain blocklist (see [Package updates](ai/guidelines/package.md#package-updates))
- `.codex/` and `.claude/` — agent configuration and scoped command permissions, copied by `janus init`
- `.github/` — issue, pull-request, and contribution templates
- `agent-images/` and `chrome-extension/` — documentation sprites and the optional browser integration
- `fta/` — FTA code-quality baselines (regenerate with `npm run quality:snapshot`)
- `temp/` — scratch space for captured command output; gitignored
