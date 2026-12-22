<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bring the notifications spec up to date with the TTS provider-disabled notice that the new tts spec says appears in the notifications tab.

Existing Issue: `product/specs/tts.md` says a local `tts` that disables a provider posts `TTS provider "<name>" disabled: <reason>.` to the notifications tab and links `[[notifications]]` for it, but `product/specs/notifications.md` describes only the `Web provider "<name>" disabled: <reason>.` line under its `plugin-failure` event, so the spec the link points at doesn't know the TTS line exists. Severity: 3/10

Existing Risk: 3/10 - A reader of the notifications spec, or a later change to the `plugin-failure` event or its toggles, treats the web line as the only provider notice and either breaks or fails to test the TTS one, which `reportProviderDisabled` in `src/web/disabled-notice.ts` posts through the same event with the subject `TTS`.

Proposal Risk: 1/10 - Only spec prose changes, so the leftover risk is the wording drifting from the subject string again, which a reviewer comparing the sentence with `reportProviderDisabled` would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "add the TTS provider-disabled notice to the notifications spec's plugin-failure event". In `product/specs/notifications.md`, extend the `plugin-failure` bullet's sentence about a local `web search` or `web fetch` that disables a provider so it also says a local `tts` that disables a provider reports through this event as `TTS provider "<name>" disabled: <reason>.`, attributed to the tab the command ran in (see `[[tts]]`), and that a remote `tts` posts none. Check the wording against `reportProviderDisabled` in `src/web/disabled-notice.ts` and the `ttsRoute` subject in `src/tts/tab-tts.ts`, and consider naming the `plugin-failure` event in the Disabled providers section of `product/specs/tts.md` so the two specs point at each other. No code or test changes; `src/web/disabled-notice.test.ts` already pins the subject parameter.


* Correct the tts help page and specs where they promise generated clips are kept across launches, which a workspaced tab's clips are not.

Existing Issue: `help/tts.md`, `product/specs/tts.md`, and the new `product/specs/state-directory.md` sentence say clips under `.janissary/tts/` are kept across launches and never swept, but the default output root is the tab's workspace from `localReadRoot` in `src/file-read/tab-read.ts`, which for a workspaced tab is its clone directory, and that clone is removed on the last tab close and the per-run workspace directory is deleted at every launch. Severity: 4/10

Existing Risk: 4/10 - A person who runs `tts` in a workspaced agent or shell tab trusts the help page, closes the tab or relaunches, and finds the clip gone, with the help page and both specs telling them it should still be there.

Proposal Risk: 2/10 - The documents state where a workspaced tab's clip lives and how long it lasts, so the remaining surprise is only for someone who doesn't read them, and the behavior itself is unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "state that a workspaced tab's tts clips live in its clone and go with it". In `help/tts.md`'s Output section and `product/specs/tts.md`'s Output section, scope the sentence about clips under `.janissary/tts/` being kept across launches to a tab whose workspace is the project root, and add that a workspaced tab writes its default clip, and every `--output`, inside its workspace clone, so the clip is removed with the clone when the last tab using it closes and at the next launch, and that a remote workspaced tab's clip goes when the remote server removes that clone. In `product/specs/state-directory.md`, make the new sentence name the project's own `.janissary/tts/` and link `[[workspaced-agent]]` for clone lifetime. Confirm the clone lifetime wording against `product/specs/workspaced-agent.md` before writing it. If a reviewer would rather keep the promise and change behavior, for example by writing default clips under the project root, that is a design change for the plan and not part of this documentation fix. No code or test changes.
