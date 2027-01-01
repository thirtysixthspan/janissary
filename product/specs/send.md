# `send` command

`send <label> <text>` delivers a line of input to a named shell or harness tab. The delivery mechanism depends on the target tab's kind.

## Command

```
send <label> <text...>
```

- `label` — the target tab's label (`claude`, `opencode`, `claude-2`, an agent name, …).
- `text` — the input to deliver as a single line.

Parsed by `parseSendCommand` in `src/commands/send.ts`; dispatched by the `send` command in
the same file.

- `send` (no args) — error: `Usage: send <label> <text>`
- `send claude` (no text) — error: `No text to send.`
- `send claude /standup` — delivers `/standup` to the tab labeled `claude`.
- `send "review notes" hello` — delivers `hello` to the tab labeled or titled `review notes`; a name containing spaces is written as one quoted value.

An unterminated quote in the target returns `Usage: send <label> <text>`. After the target, quotes stay in the text even when unmatched. Janissary trims the text and replaces each run of whitespace with one space, including inside quotes. For example, `send worker echo "one  two` delivers `echo "one two`.

## Routing by tab kind

| Target tab kind | Delivery |
| --- | --- |
| Running harness | Janissary sends the line as one input followed by a separate Enter. Claude and Codex receive a bracketed paste so the harness treats the complete line as one input before submitting it. OpenCode and SSH receive plain text. |
| Shell tab (plugin tab with an owned terminal and a command queue) | The text joins the shell tab's FIFO command queue and runs through its command bar: application commands run in the app, and unclaimed lines are submitted to zsh. |
| Harness that has exited | error: `Tab "<label>" is not a running harness.` |
| Plugin without an owned terminal, plugin whose terminal takes no input such as a web server tab, image / page / markdown view | error: `Tab "<label>" does not accept input.` |
| No such tab | error: `No tab named "<label>".` |

## Output

On success, the sender's transcript records:

```
→ claude: /standup
```

Errors from the routing table above are appended to the **sender's** transcript, so a failed
send — interactive or scheduled — is always visible. `send` is fire-and-forget: there is no
read-back of the target's output into the sender's transcript. Harness output stays in its
own xterm buffer; shell output stays in the target shell’s terminal.

## Composing with `schedule`

`send` is an ordinary command, so `schedule` composes with it unchanged — the scheduler stores
`send <label> <text>` as the entry's command and dispatches it into the *owning* tab (the tab
that ran `schedule`), which runs `send` and forwards to the target:

```
schedule standup every day at 9am send claude /standup   → types /standup into the claude harness every morning
schedule sweep   every 1h        send worker db vacuum    → runs `db vacuum` in the worker shell tab hourly
```

The scheduler's `## scheduled ##` comment marker is stripped before the command runs (see
[[comments]]), so `send`'s parser never sees it.

Alternatively, `schedule NAME in <tab> <form> <cmd>` attaches the timer to the target tab
directly — the entry then lives in (and its schedule window shows in) the target tab rather
than the sender's (see [[scheduling]]).

## Tab-completion

Typing `send <partial>` completes the first argument against every open tab's label and display
title (all tabs, not just agents). A spaced title is suggested inside quotes, and both `send` and
`queue` read a quoted multi-word name as a single target, so such a suggestion is accepted as a
whole. `close` and `exit` keep receiving unquoted suggestions because they read the entire
remaining text as the name (see [[tabs]]).

## Non-goals

- Sending to inline terminal cards (PTYs embedded in a transcript) — only top-level
  tabs are addressable.
- Sending **from** a harness tab — harnesses are pure PTYs with no command parser, so `send`
  can only be run from a shell tab.
- Addressing by tab number (`send 2 ...`) — labels only.
