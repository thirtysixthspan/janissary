# Send input to a tab

<img class="agent-float" src="/agents/fariz-south.png" alt="" />

`send <tab> <text>` delivers a line of input to any tab, as if you had typed it there yourself:

```
send claude /standup
send worker db sqlite list
```

Name the tab by its label, the way it appears in the strip. A tab you renamed answers to its display name too, ignoring case; quote the name if it contains spaces. `Tab` completes the name against every open tab, so you rarely have to type it in full. Tab numbers don't work here — `send 2 …` looks for a tab actually named `2`.

`send` reads the first name after it as the tab name, and a name with spaces works when it is quoted. Say you renamed a tab to `review notes`: `send "review notes" hello` delivers `hello` to it, and `Tab` completes a spaced name inside quotes for you. Without quotes, `send review notes hello` reads `review` as the name and fails with `No tab named "review".`. `close` and `exit` complete differently: `Tab` keeps their names unquoted because both commands read the entire remaining text as the name. Only top-level tabs can be addressed, so a terminal card embedded in a transcript can't receive a `send`.

Everything after the tab name is delivered as one line. Runs of spaces between words collapse to a single space, so `send worker echo   a    b` types `echo a b`.


## What happens depends on the tab

For a [harness](/user-documentation/advanced-agents/harness) or [SSH](/user-documentation/advanced-agents/harness#ssh-sessions) tab, the text is typed into the terminal and submitted, exactly like typing into it by hand. That's how you drive a running `claude` or `codex` session from somewhere else. A [shell tab](/user-documentation/command-bar/shell) receives the line through its command bar: application commands run in the app, while unclaimed lines go to zsh. The line joins the shell's FIFO queue and waits for zsh's prompt when the shell is busy.

A shell or plugin tab that is still provisioning its workspace accepts a `send` before it owns a terminal. The line waits in that tab's queue and runs once the terminal starts, just like a line queued while the shell is busy. See [Queue commands for a shell](/user-documentation/command-bar/queue) for how waiting lines behave.


Other view tabs that never own a terminal do not accept input. Image, page, markdown, and editor tabs have no input line to deliver to.

## Where the result goes

<img class="agent-float left" src="/agents/hakim-south-west.png" alt="" />

Your own transcript records what you sent:

```
→ claude: /standup
```

That's the whole acknowledgement. `send` is fire-and-forget: the target's output stays in the target's tab, and nothing is read back to you. To watch what a tab does with what you sent, switch to it, or point a [monitor](/user-documentation/advanced-agents/monitoring) at it.

Errors land in *your* transcript rather than the target's, so a send that went nowhere is always visible — including one fired by a schedule while you were elsewhere:

| Message | What happened |
|---|---|
| `Usage: send <label> <text>` | You typed bare `send` |
| `No text to send.` | You named a tab but gave it nothing to type |
| `No tab named "<label>".` | No open tab has that label or display name |
| `Tab "<label>" is not a running harness.` | The harness in that tab has exited |
| `Tab "<label>" does not accept input.` | The target is a view tab |

## Send on a schedule

`send` is an ordinary command, so [`schedule`](/user-documentation/command-bar/scheduling) drives it like any other:

```
schedule standup every day at 9am send claude /standup
schedule sweep every 1h send worker db sqlite list
```

The timer lives in the tab you ran `schedule` in, and each firing sends to the target from there. To put the timer in the target tab instead, use the `in <tab>` form of `schedule`.

## Where you can run it

<img class="agent-float" src="/agents/tahir-south-west.png" alt="" />

From any shell tab. A harness tab has no command bar of its own — everything you type there goes to the harness — so you can't send *from* one, only *to* one.
