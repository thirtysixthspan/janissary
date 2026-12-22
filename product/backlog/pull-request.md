<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the tts help page and specs where they promise generated clips are kept across launches, which a workspaced tab's clips are not.

Existing Issue: `help/tts.md`, `product/specs/tts.md`, and the new `product/specs/state-directory.md` sentence say clips under `.janissary/tts/` are kept across launches and never swept, but the default output root is the tab's workspace from `localReadRoot` in `src/file-read/tab-read.ts`, which for a workspaced tab is its clone directory, and that clone is removed on the last tab close and the per-run workspace directory is deleted at every launch. Severity: 4/10

Existing Risk: 4/10 - A person who runs `tts` in a workspaced agent or shell tab trusts the help page, closes the tab or relaunches, and finds the clip gone, with the help page and both specs telling them it should still be there.

Proposal Risk: 2/10 - The documents state where a workspaced tab's clip lives and how long it lasts, so the remaining surprise is only for someone who doesn't read them, and the behavior itself is unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "state that a workspaced tab's tts clips live in its clone and go with it". In `help/tts.md`'s Output section and `product/specs/tts.md`'s Output section, scope the sentence about clips under `.janissary/tts/` being kept across launches to a tab whose workspace is the project root, and add that a workspaced tab writes its default clip, and every `--output`, inside its workspace clone, so the clip is removed with the clone when the last tab using it closes and at the next launch, and that a remote workspaced tab's clip goes when the remote server removes that clone. In `product/specs/state-directory.md`, make the new sentence name the project's own `.janissary/tts/` and link `[[workspaced-agent]]` for clone lifetime. Confirm the clone lifetime wording against `product/specs/workspaced-agent.md` before writing it. If a reviewer would rather keep the promise and change behavior, for example by writing default clips under the project root, that is a design change for the plan and not part of this documentation fix. No code or test changes.
