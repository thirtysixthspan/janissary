<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the user documentation's tell-role grant counts and command lists, which the pull request's two new tts native commands made stale.

Existing Issue: The ACP agent and roles user documentation pages still say the built-in tell role grants thirty-four of the thirty-six native commands and list tell's commands without `tts text` and `tts file`, while the pull request adds those two native commands to the vocabulary and to tell's default grants, so tell now grants thirty-six of thirty-eight. Severity: 2/10

Existing Risk: 3/10 - A user reading the docs site concludes an agent run under tell cannot speak text and misreads which native commands exist, and the docs disagree with `help/roles.md`, `help/tell.md`, and `product/specs/roles.md`, which the pull request already updated.

Proposal Risk: 1/10 - The change is prose in two documentation pages; the only way it goes wrong is a miscount, which a reader comparing it with `NATIVE_ACP_COMMANDS` and the tell default grants would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "Correct the user documentation's tell-role grant counts and command lists, which the pull request's two new tts native commands made stale.". In `documentation/user-documentation/advanced-agents/acp-agent.md` and `documentation/user-documentation/tab-types/roles.md`, change "thirty-four of the thirty-six native commands" to the count the code now gives (count `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts` and the tell default grants in `src/plugins/roles/default-roles.ts`; the expected result is thirty-six of thirty-eight, still leaving out `tab` and `memory export`), and add speaking text or a text file aloud with `tts text` and `tts file` to each page's description of what tell starts with, matching the wording of `help/roles.md` and `product/specs/roles.md`. Search the rest of `documentation/` for other native-command counts or tell-grant lists the two new commands made stale (for example `rg -n -i "thirty|native commands" documentation/`) and fix each one found. Follow `ai/guidelines/user-documentation.md` and `ai/guidelines/human-writing-guidelines.md`. Verify with `npm run docs:build` if the docs build is available, and confirm no page still states the old counts.
