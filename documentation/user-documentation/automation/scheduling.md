# Scheduling

<img class="agent-float" src="/agents/orhan-south.png" alt="" />

`schedule` runs a command later — once, or on a repeating schedule:

```
schedule standup every day at 9:00 notify daily check-in
schedule tests every 2h npm test
schedule reminder at 3:35pm clear
```

The first word after `schedule` names the timer (`standup`, `tests`, `reminder`); the rest says when, and everything after the time expression is the command to run. When a timer fires, its command runs in the tab that owns it exactly as if typed there.

## Schedule forms

| Form | Meaning |
|---|---|
| `schedule <name> at <time> <cmd>` | Once, at a clock time — today, or tomorrow if it's already passed |
| `schedule <name> on <date> [at <time>] <cmd>` | Once, on a date (9:00am if no time given) |
| `schedule <name> every <N><m\|h\|d\|w> <cmd>` | Repeating at an interval — first run one interval from now |
| `schedule <name> every day at <time> <cmd>` | Repeating daily at a clock time |
| `schedule <name> every <weekday> at <time> <cmd>` | Repeating weekly (`monday`…`sunday`) at a clock time |

Times accept `3:35pm`, `2pm`, or 24-hour `14:00`. Dates accept `august 12th`, `aug 12`, or `8/12`. A month or weekday name needs at least its first three letters, so `mon` works for `monday`. Intervals are whole numbers above zero, like `30m` or `2h`.

### When the time has already passed

A time that is now or earlier counts as passed. `at 3pm` then waits for tomorrow, and `every monday at 9am` typed on a Monday afternoon waits for the following Monday. A date that has passed this year, like `on aug 12` in September, runs next year.

### Names and messages

The first word is the timer's name. `list`, `cancel`, `clear`, and `system` can't be names, because each starts a different command. Names are case-sensitive and must be unique within a tab. Keywords such as `at`, `every`, `in`, `list`, and `system` are read in any letter case, but a timer's name keeps the spelling you typed. Adding one that exists prints `A scheduled command named "standup" already exists.`

A good command prints a confirmation, and nothing is scheduled until you see it:

```
Scheduled standup: every day at 9:00am — notify daily check-in
```

When a form fits the pattern but holds a bad value, you get a specific reply instead of the full usage line:

- `Invalid time: "<token>".`
- `Invalid date. Try "on august 12th" or "on 8/12".`
- `Invalid interval or day: "<token>".`
- `No command to schedule.` when nothing follows the schedule form.

Anything else that doesn't fit, such as an unknown keyword after the name, prints the `Usage:` line. Nothing changes in either case.

## Watching what's scheduled

While the active tab has timers, a small **schedule** window floats at the top right listing each one with its next run time; recurring timers are shown in the accent color. It disappears when the tab's schedule is empty.

![The floating schedule window listing two timers with their schedules and next run times.](/screenshots/schedule-window.png)

In the web app, a clock icon in the tab's metadata bar opens this same panel: it lights up whenever the tab has a scheduled entry, and stays dark and unclickable with an explanatory tooltip when it doesn't. Hovering the lit icon shows the panel; moving away hides it again. Clicking pins the panel open until you click a second time. Switching to a tab with scheduled entries auto-shows its panel for five seconds before fading, and a panel that was empty auto-shows the same way when its tab gains its first entry; moving the pointer onto the icon (or, in a shell tab, onto the panel) during that window cancels the fade and hands off to normal hover behavior. An inactive harness tab, such as one in the other split pane, never auto-shows and stays hidden even if you pinned it. In a shell tab the panel accepts pointer events, so hovering the panel itself keeps it open. Over a harness terminal only the clock button is a hover target, so the panel never intercepts terminal input; an ssh harness tab is the exception, since its status panels are interactive too. When both panels show, the schedule panel sits directly below the connections panel.

To manage timers from the command bar:

```
schedule list              every timer in this tab, with next-run times
schedule cancel tests      remove one (reports if there's no such name)
schedule clear             remove them all
```

`schedule list` prints one line per timer, `<name>  <schedule>  (next: <when>)  <command>`. These replies tell you what happened:

| Reply | Meaning |
|---|---|
| `No scheduled commands.` | `list` or `clear` found nothing |
| `Cancelled tests.` | `cancel` removed the timer |
| `No scheduled command "tests".` | `cancel` found no timer with that exact name |
| `Cleared 3 scheduled commands.` | `clear` removed them (`Cleared 1 scheduled command.` for one) |
| `Usage: schedule cancel <name> [in TAB]` | `cancel` had no name |

All three commands accept a trailing `in <tab>`. `cancel` and `clear` replies then end with ` in <tab>` before the period, as in `Cancelled standup in bilal.` `list` doesn't add it: `schedule list in bilal` prints the same rows, and the same `No scheduled commands.` when empty, as `schedule list`. Extra words after `list` or `clear`, or after `cancel <name>`, print the full `Usage:` line and change nothing.

## Project system schedules

System schedules belong to the project rather than a tab, so they survive tab closure and app restarts. They run a named runscript:

```
schedule system deploy at 5pm script deploy
schedule system cleanup every day at 2am script cleanup
schedule system list
schedule system pause cleanup
schedule system resume cleanup
schedule system cancel deploy
schedule system clear
```

Use any of the five schedule forms above before `script <name>`. The script must already exist and use a valid lowercase name. Names may repeat; `schedule system cancel <name>` removes every matching entry, paused ones included. `list` shows each name, schedule, next run, and runscript, with `(paused)` in place of the next run for a paused one. An empty list or clear reports `No scheduled commands in system.`; a successful clear reports `Cleared <n> scheduled commands in system.`. A successful add replies `Scheduled <name> system: <spec> (script <runscript>).`. A cancel replies `Cancelled <name> in system.`, or `No scheduled command "<name>" in system.` when nothing has that name. A missing script reports `No runscript named "<name>".`; a script that can't be read safely reports `Could not read runscript "<name>".`. Other malformed system commands show `Usage: schedule system NAME <form> script <name> | schedule system list | schedule system cancel <name> | schedule system pause <name> | schedule system resume <name> | schedule system clear`.

`schedule system pause <name>` pauses every active recurring schedule with that exact name and replies `Paused <name> in system.`, including when they are all already paused. One-shot entries don't count: when no recurring schedule has that name you get `No recurring scheduled command "<name>" in system.`. `schedule system resume <name>` clears the pause on every paused schedule with that name and replies `Resumed <name> in system.`, or `No paused scheduled command "<name>" in system.` when none is paused. Neither verb changes anything when it finds nothing. A save that fails prints only `Could not save system schedules.`, with no success message, and leaves every entry as it was. [Tab completion](/user-documentation/command-bar/tab-completion) offers `pause` and `resume` beside `list`, `cancel`, and `clear` after `schedule system`; after `pause` it offers only active recurring names, and after `resume` only paused ones.

`system` immediately after `schedule` is reserved for this project-level grammar, and `pause` and `resume` are reserved right after it. An entry already stored under either of those names still loads, fires, and can be cancelled with `schedule system cancel <name>`, but any other shape after those words returns the system usage message. The `in <tab>` clause still targets a tab named `system` in ordinary tab schedules. System commands need no eligible tab to issue from or target; their output still appears in the tab you typed them in.

When an active system schedule comes due, Janissary reads the script, starts the managed system shell if it isn't running, and adds every line of the script to the end of that shell's [command queue](/user-documentation/command-bar/queue#runscripts-in-the-system-shell) as one batch. Entries that share a name fire independently, each on its own key. A paused recurring schedule never fires. Pausing one before its lines are queued skips that occurrence. If you resume it, the next run moves to the first scheduled time strictly after you resume; the skipped occurrence queues nothing and posts no `ran` notice, and lines already queued from an earlier firing still run. Preparation that finishes after the resume can't move that next run. A pause or resume posts nothing to [notifications](/user-documentation/tab-types/notifications), and a pause survives a restart. For a queued batch, Janissary posts `System schedule <name> ran: script <script>` as soon as the lines enter the queue. A failing line doesn't stop the lines after it, and no notice reports a single line's failure. Queued lines aren't saved, so a restart never replays work that was still waiting.

An empty script posts no `ran` notice. A missing script posts its [missing-script notice](/user-documentation/tab-types/notifications#system-schedule-notices). Both of those still count as that run, so a one-time schedule is spent and a recurring one moves to its next time. If the system shell can't start, or the script can't be read safely, the schedule stays due and tries again on a later check.

A system schedule that came due while Janissary was closed doesn't run when you start it again. Janissary posts a [missed-run notice](/user-documentation/tab-types/notifications#system-schedule-notices) instead. A missed one-time schedule is removed, and a missed recurring one moves to its next future time, skipping everything it missed while the app was closed. A paused recurring schedule is left alone: it isn't reported as missed, and its next run doesn't change, so the pause survives the restart. If the save that records the recovery fails, the due entries stay in memory but don't fire during that startup.

If the saved file is corrupt or uses a format this version can't load, Janissary prints `System schedules could not load: …` to stderr and starts up anyway. It leaves the file as it is until a valid save replaces it.

System schedules are saved in `.janissary/system-schedules.json`, and runscripts live in `.janissary/scripts/`. Both paths survive launch cleanup, so your schedules and scripts are still there when you start Janissary again. In a Git project, Janissary adds whichever path Git does not already ignore to your clone's `.git/info/exclude` when it saves a schedule or reads a runscript. It never edits your `.gitignore`. Each Git check has a 60-second deadline. If a check times out during a schedule save, the save fails. Janissary retries the checks the next time you save a schedule or read a runscript. If setting up those exclusions fails, Janissary prints `System schedule paths could not be excluded from Git: …` to stderr, and startup, the runscript list, and script reads continue as normal. If Git already tracks the schedule file or a runscript, Janissary can't exclude it, and saving a system schedule fails with `Could not save system schedule.` Cancelling or clearing fails with `Could not save system schedules.` when a save doesn't go through. A failed save leaves the existing schedules as they were.

## Run a runscript now

Run a project runscript immediately with `execute <name>`:

```
execute deploy
```

The commands run in the project's managed system shell, even when you type the command from a workspaced shell. They share the system shell's FIFO with scheduled runs, and a failing line does not prevent later lines from running. All of a script's lines join the end of the queue as one batch, so another run can't slip lines in between them. Blank lines and lines starting with `#` are skipped. Manual runs do not create a schedule or a scheduled-run notice, and a successful run prints nothing. An empty script is a successful no-op.

Three replies mean nothing ran:

- `Usage: execute <name>` for a missing or invalid name. Names use lowercase letters and digits, with single hyphens between words.
- `No runscript named "<name>".` when no such script exists.
- `Could not read runscript "<name>".` when the script exists but can't be read.

If the system shell can't start, no lines are queued, and you get the usual `System shell could not start` notice.

Type `edit <name>` to open an existing runscript in the editor. An exact file target in your current working directory wins over the runscript. A missing bare name is not created automatically.

## Scheduling into another tab

<img class="agent-float left" src="/agents/selim-south-east.png" alt="" />

An `in <tab>` clause right after the name attaches the timer to a different tab:

```
schedule standup in bilal every day at 9:00 help
schedule list in claude
schedule cancel standup in claude
```

The timer belongs to the target tab. It appears in that tab's schedule window and fires there; your tab gets only the confirmation. You can name the target by its tab label or display alias, in any letter case. If two tabs match, the first one in tab order wins. The timer is stored under the tab's real label, and the confirmation names that label (`Scheduled standup in bilal: …`), however you typed it. Errors repeat the name as you typed it.

Harness tabs and plugin tabs that own a live terminal, including shell tabs, are valid targets. A due timer in a shell tab is typed into zsh just as if you had entered it at the terminal. The optional monitor tab for an autonomous `agent` run isn't schedulable. Other view tabs are refused with `Tab "<label>" cannot run scheduled commands.`, and a missing tab name returns `No tab named "<label>".` The `in <tab>` form is also the only way to manage a harness tab's timers, since a harness has no command bar of its own.

The target is read as a single word. An alias with a space in it, like `my tab`, can't be targeted, and quoting it doesn't help. [Tab completion](/user-documentation/command-bar/tab-completion) offers spaced aliases without quotes, and `schedule` can't use them. Use the tab's label, or [rename](/user-documentation/getting-started/tabs#renaming-a-tab) the tab to a one-word alias.

## How firing behaves

<img class="agent-float" src="/agents/ahmed-south-west.png" alt="" />

In a shell tab, the command is dispatched as if typed. The command dispatches immediately even when the agent is busy. It goes straight to the shell's terminal and doesn't wait in the shell's [command queue](/user-documentation/command-bar/queue). In a [harness tab](/user-documentation/advanced-agents/harness), the command is typed into the harness as a line of input, and if the harness isn't accepting input yet, the timer stays due and retries until it lands. A timer that fires into a harness or a terminal-backed plugin tab types its text straight into that terminal, so application command settings, such as a disabled command, don't change what it delivers; only a shell tab's dispatched command is checked against them. A harness tab gets at most one due timer per tick; a second timer due at the same time waits for a later tick. After firing, a one-shot timer is removed; a recurring one advances to its next run.

A tab's timers live as long as the tab: closing it drops them, and no launch brings them back. The hidden `system` shell's own tab timers also end when its shell exits, even though its tab stays and a fresh shell starts at the project root. Project system schedules belong to the project, so they carry on. An auto-resume is an ordinary entry named `auto-resume`: it is appended beside your own timers on a harness tab rather than replacing them, and a later auto-resume replaces the earlier one by id. See [Resuming after a usage limit](/user-documentation/advanced-agents/harness#resuming-after-a-usage-limit).

A command delivered more than five seconds late posts `<command> ran <duration> late` to [notifications](/user-documentation/tab-types/notifications), with `(system was asleep)` appended when it missed its time because your machine was asleep. The duration reads as seconds (`45s`), minutes (`12m`), hours and minutes (`2h 5m`), or days and hours (`3d 4h`). When several entries are overdue at once, each posts its own notification as it is delivered. An entry on a tab whose session has ended never fires. See [Sleep and resume](/user-documentation/getting-started/sleep-and-resume#overdue-scheduled-commands) for the rest of what happens to a timer while you're away.

Since launching a harness is an ordinary command, you can schedule one with a starting prompt too — wrap the whole [`harness … with <prompt>`](/user-documentation/advanced-agents/harness) command:

```
schedule deploy at 5pm harness claude with fix the failing tests
```

This opens a fresh harness tab at 5pm and feeds it that prompt as soon as it's ready. Use this for immediate or one-shot launches; a recurring schedule that would spawn a harness on every firing is out of scope.

## Seeing every schedule at once


`schedules` (plural) opens one tab that aggregates every scheduled command across every open tab and every project system schedule into a single list. Project system schedules sit in their own section above the tab-owned entries, and each section is ordered by next-to-run. Project system schedules appear even when the managed system shell isn't visible. The floating schedule window still shows only the active tab's own timers, and rows stay separate even when a system schedule and a tab timer share a name. There's only ever one schedules tab; a second `schedules` reuses it instead of opening another.

```
schedules         open (or focus) the aggregated list
schedules left    dock it in the left sidebar
schedules right   dock it in the right sidebar
```

On a docked tab, bare `schedules` brings it back to the center.

![The aggregated schedules tab listing two timers with their owning tab, next-run time, spec, and command.](/screenshots/schedules-tab.png)

The tab has no command bar. Its header carries a **+** button that opens the New schedule dialog, described in [Scheduling from a dialog](#scheduling-from-a-dialog). The full columns are `#`, `Agent`, `Id`, `Timing`, `Next Run`, and `Command`; system rows show `system` as the agent and `script <name>` as the command. Recurring entries are shown in the accent color, matching the schedule window. Docked into a sidebar, the columns are `#`, `Next Run`, `Id`, and `Agent`, so the command and spec are dropped to fit the narrower width, and **Next Run** shows the time of day only, with the date omitted. The system section is titled `System Schedules` and the tab-owned section is titled `Tab Schedules`, each with its own column headings, and rows are numbered continuously down the list. A section with no rows isn't shown. Each column is only as wide as its longest value, so the columns stay close to their content. `Timing` and `Next Run` wrap onto more lines when they don't fit, while a command too long for its column is shortened with an ellipsis; hovering a shortened cell shows its full text. Either way the list updates live as timers fire and new ones are added, with no need to reopen it, and shows "No scheduled commands." when no tab or project schedule exists. The tab has no clear button. To clear timers in bulk, run `schedule clear` in a tab to clear that tab's timers, or `schedule system clear` to clear the project system schedules.

Each active recurring system row has a Pause control just before its trash control; a paused row has a Resume control there instead. One-shot system rows and tab-owned rows leave that cell empty. The control's icon, tooltip, and accessible name are `Pause schedule <id>` or `Resume schedule <id>`. Pressing it acts immediately with no dialog and without changing the selection. A paused row shows `paused` in its Next Run cell, in muted color, and keeps its place by stored next-run time. When docked, the word `paused` shows whole in that cell rather than a time of day. While the list has focus, `Space` or `p` pauses the selected recurring system row and resumes it when paused. A pause or resume whose save fails leaves the row as it was with no message.

Click a row to select it; double-click it, or press `Enter` with it selected, to jump to its owner. Focusing a system row reveals the managed system shell, or recovers it if needed, before showing it. `↑`/`↓` move the selection one row at a time, and `Home`/`End` jump to the first or last row. Pressing `Backspace` or `Delete` on a selected row opens a confirmation dialog — `Delete schedule "<name>"?` with **Delete** and **Cancel**. **Cancel** is selected when it opens, so pressing `Enter` right away keeps the timer. `y` deletes, `n` or `Escape` cancels, and `←`/`→` switch the selected button. Clicking outside the dialog does nothing. Each row also ends in a trash icon that opens the same dialog for that row. Confirming a tab-owned row cancels that timer in its owning tab, the same as `schedule cancel <name>` run there. Confirming a system row deletes only that schedule by its key; `schedule system cancel <name>` removes every system schedule with that name. Creating a schedule from this tab uses the **+** button. Editing a schedule still happens with the `schedule` command in the tab that owns it. The first row is selected when the list arrives, and moving the selection scrolls the list to keep the selected row in view. Pressing a row's trash control or the **+** button does not move the selection.

Like the [notifications feed](/user-documentation/tab-types/notifications), the schedules tab can dock into either sidebar and shares that sidebar with other dockable tabs rather than displacing them; while docked, a slim header above the list carries the **+** button and a button to cycle it to the other side. The header stays when the list is empty, so an empty docked tab can still be cycled left↔right.

## Scheduling from a dialog

In the web app, typing bare `schedule` — the word with nothing after it — opens a **New schedule** dialog instead of printing the `Usage:` message. (The terminal app still prints `Usage:` for a bare `schedule`.) The **+** button in the [schedules tab](#seeing-every-schedule-at-once) opens the same dialog.

The target dropdown lists eligible tabs and a separate **Project (system)** target. The managed system shell isn't listed as a tab target. Project mode builds a `schedule system …` command, so the dialog never addresses the system shell as a tab with `in system`. The dialog defaults to the tab you're on, or to **Project (system)** when you're on the system shell. Opened from the schedules tab, it defaults to the first tab that can hold a schedule, since the schedules tab itself can't, or to **Project (system)** when no tab can. If the target you picked last time is gone or can't hold a schedule anymore, the dialog picks a new default the same way: the tab you're on if it's eligible, then the first eligible tab, then **Project (system)**. An autonomous `agent` run's optional monitor tab isn't schedulable.

In tab mode, choose one of the five schedule forms above and enter the command to run. In **Project (system)** mode, choose an existing runscript instead of entering a command. For example, a runscript named `deploy` can be scheduled with `schedule system deploy at 5pm script deploy`. The picker lists valid `.rs` files from `.janissary/scripts/`. If none are available, it shows `No valid runscripts. Add a valid .rs file under .janissary/scripts.` and keeps **Schedule** disabled. If a script disappears while the dialog is open, the dialog clears that choice and you must pick another listed script. The cleared choice stays blank even if the script reappears or you reopen the dialog.

**Schedule** stays disabled until the name, the selected form's required value, and the command or runscript for the chosen target are filled in. Submitting is equivalent to typing the same `schedule` command by hand, so duplicate-name, parse, or missing-script errors use the normal command path. **Cancel** or `Escape` closes the dialog without scheduling anything. Clicking outside the dialog leaves it open. Reopening the dialog in the same app window restores your entries, including the command draft and runscript choice when you switch targets. Reloading the page starts the dialog from its defaults.

The dialog only creates new timers — manage existing ones with `schedule list` / `cancel` / `clear`, or the schedules tab above.
