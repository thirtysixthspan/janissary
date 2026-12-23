# issues

<!-- Accepts Problem Items and Change Items. Format: ai/guidelines/backlog.md -->

## ready

* auto approve is failing when multiple subagents simultaneously ask for permission and backing off after 5 attempts. the logic needs updating to deal with many different permission prompts coming in at the same time. each approval works, but another approval awaits right behind it and the backoff mechanism quits to early.

* update review pull request to accept a list of review types it should execute, with a default of all of them. then update build-a-complex-feature and build-a-feature to stop requesting subsequent reviews of a given type in later rounds if prior rounds of that type have come up with no results.

## deferred

## declined
