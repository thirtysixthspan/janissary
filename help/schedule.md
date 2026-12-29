### schedule

Create or manage a tab's timers, or schedule an existing project runscript.

**Usage**

`schedule <name> [in <tab>] at <time> <command>`

`schedule <name> [in <tab>] on <date> [at <time>] <command>`

`schedule <name> [in <tab>] every <N><m|h|d|w> <command>`

`schedule <name> [in <tab>] every day at <time> <command>`

`schedule <name> [in <tab>] every <weekday> at <time> <command>`

`schedule list [in <tab>]`

`schedule cancel <name> [in <tab>]`

`schedule clear [in <tab>]`

`schedule system <name> at <time> script <runscript>`

`schedule system <name> on <date> [at <time>] script <runscript>`

`schedule system <name> every <N><m|h|d|w> script <runscript>`

`schedule system <name> every day at <time> script <runscript>`

`schedule system <name> every <weekday> at <time> script <runscript>`

`schedule system list`

`schedule system cancel <name>`

`schedule system pause <name>`

`schedule system resume <name>`

`schedule system clear`

**Use cases**

- Run a tab command at a later time or on a recurring schedule.
- Target another tab's schedule by its label or display alias with `in <tab>`; omit it to use the issuing tab.
- List, cancel, or clear timers for the issuing tab or a named tab.
- Schedule, list, cancel, pause, resume, or clear project-owned schedules that run existing runscripts and persist across restarts; `pause` and `resume` apply to recurring schedules.
- System schedules and runscripts survive launch cleanup in `.janissary/system-schedules.json` and `.janissary/scripts/`. In a Git project, Janissary adds either path to the clone's `.git/info/exclude` when Git does not already ignore it; it never edits `.gitignore`. If Git already tracks the schedule file or a runscript, saving a system schedule fails with `Could not save system schedule.`
- If `.janissary/system-schedules.json` is corrupt or uses an unsupported format, Janissary prints `System schedules could not load: …` to stderr and still starts up. It leaves the file unchanged until a valid save replaces it.
- If a Git exclusion check times out after 60 seconds, the schedule save fails. Janissary retries the checks the next time it needs them. If Git exclusion setup fails, Janissary prints `System schedule paths could not be excluded from Git: …` to stderr without stopping startup, cataloging, or reads.
- For one-shot schedules, `at <time>` uses the next occurrence of that time, and `on <date>` defaults to 9:00am when no time is given.
- A time that is now or earlier rolls to the next day. A date that has passed this year rolls to next year.
- Month and weekday names need at least three letters, so `aug` and `mon` work.
- Recurring schedules accept an interval in minutes, hours, days, or weeks, or a daily or weekday time.
- The first word is the timer's name. `list`, `cancel`, `clear`, and `system` can't be names, and names are case-sensitive.
- Grammar keywords are case-insensitive, so `AT`, `EVERY`, `IN`, and `SYSTEM` work. Timer and runscript names keep their spelling.
- The words `pause` and `resume` are reserved management words immediately after `schedule system`, so a token in that position is read as the verb rather than a schedule name. An entry already stored under either name still loads, fires, and can be cancelled with `schedule system cancel <name>`.
- The `in <tab>` target is one word, so an alias that contains a space can't be targeted.
- A bad value gets its own reply: `Invalid time: "<token>".`, `Invalid date. Try "on august 12th" or "on 8/12".`, `Invalid interval or day: "<token>".`, or `No command to schedule.`
- System schedules use an existing runscript instead of a free-form command.
- `schedule system list` shows `(paused)` in place of the next run for a paused schedule.
- `schedule system pause <name>` pauses recurring schedules with that name and replies `Paused <name> in system.`, or `No recurring scheduled command "<name>" in system.` when no recurring schedule has that name. `schedule system resume <name>` replies `Resumed <name> in system.`, or `No paused scheduled command "<name>" in system.` when none is paused. One-shots alone don't count as recurring.
- A successful system add replies `Scheduled <name> system: <spec> (script <runscript>).`; `schedule system cancel <name>` replies `Cancelled <name> in system.` or `No scheduled command "<name>" in system.`
- System entries are keyed individually, so two with the same name fire independently. System commands need no eligible tab to issue from or target; their output appears in the issuing tab.
- A recurring schedule that spawns a harness on each firing is out of scope; use a one-shot for that.
- A failed save during add prints only `Could not save system schedule.`; during cancel, pause, resume, or clear it prints only `Could not save system schedules.`. No success message is printed and no entry changes.
- Tab completion after `schedule system` offers `pause` and `resume` beside the other management words; after `pause` it offers active recurring names, and after `resume` paused names.
- A system schedule that came due while Janissary was closed is reported as missed and does not run, unless it is paused. A paused one keeps its next run and is not reported as missed.

**Examples**

- `schedule standup every day at 9am /standup` schedules a recurring command in the issuing tab.
- `schedule deploy in reviewer at 5pm npm run deploy` schedules a command in the tab named `reviewer`.
- `schedule list in claude` lists timers in the `claude` tab.
- `schedule cancel standup in claude` cancels that tab's `standup` timer.
- `schedule clear in claude` removes all timers from the `claude` tab.
- `schedule system nightly at 5pm script deploy` schedules the existing `deploy` runscript for the project.
- `schedule system list` lists project-owned schedules.
- `schedule system cancel nightly` cancels project schedule `nightly`.
- `schedule system pause nightly` pauses recurring project schedule `nightly`, replying `Paused nightly in system.`
- `schedule system resume nightly` resumes paused project schedule `nightly`, replying `Resumed nightly in system.`
- `schedule system clear` removes all project-owned schedules.
