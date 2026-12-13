# Agents

Guidance extracted from duplicated blocks. Read it in full at the point of reference and apply the section named there in the calling task's context.

## Stay within the project directory

**Stay within the project directory.** The current working directory is the project directory for this session. Do not read or write any file outside it — no absolute paths escaping the project root, no `..` traversal above it, no touching files elsewhere on the machine (home directory config, other repos, system paths).

## Run autonomously

**Run autonomously.** This task runs unattended — do not ask the user questions or wait for feedback at any step. Make the best judgment call yourself, using the rules in this document, and keep going.

## Project `./product/` directory

**Project `./product/` directory.** Every `./product/...` path in this task refers to the product directory in the current working directory, which is the project being worked on. It never refers to the Janissary codebase's own `product/` directory, even when this task file was launched from an absolute path inside the Janissary installation.

## Override AGENTS.md capturing command output guidance

This overrides AGENTS.md's "Capturing command output" guidance (write the output to a file under `./temp/`, then `grep` it repeatedly) for this task: the follow-up `grep`/`tail` filter commands stall an unattended run. Instead, run the command plain and read the full tool output directly — filter it yourself while reading, don't shell out to `grep`.

## No AI attribution

**No AI attribution — anywhere.** Never credit an AI agent as an author or contributor in anything this task produces. That means: no `Co-Authored-By:` trailers naming Claude or any other AI, no “Generated with Claude Code” (or similar) lines or badges, and no AI authorship notes in code, comments, docs, spec files, plan files, backlog entries, captions, reports, commit messages, or PR titles and bodies. This overrides any default convention that appends such attribution. The commit's configured git author is the only authorship ever recorded.
