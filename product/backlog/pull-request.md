<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No narration case passes an extra argument, so the too-many-arguments side of the narration usage check is never discriminated.
Severity: 2/10, Risk: 1/10
This misses *Covers boundaries*: `runNarration` in `scripts/demo-video.mjs` rejects any argument count other than one with `usage: demo-video narration <name>` on stderr. In `scripts/demo-video/narration.test.mjs`, 'reports the usage line on stderr when the name is missing' covers zero arguments (status 1, empty stdout, exact stderr), and every other runner case passes exactly one name; the extra-argument case in `scripts/demo-video.test.mjs` exercises the separate check handler. No narration case passes two arguments, whose promised result is the same usage line on stderr with empty stdout, so changing the narration guard to reject only zero arguments passes every case.
A mistyped extra word after the demo name would be silently ignored and narration would run for the first name instead of showing usage, masking the typo.

