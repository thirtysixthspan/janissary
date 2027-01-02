# Asking a persona for a change

<img class="agent-float" src="/agents/selim-south.png" alt="" />

An editor tab can ask an AI persona for a change to the text it's editing and apply the answer inline, without leaving the buffer and without opening a [monitor](/user-documentation/advanced-agents/monitoring) reporting tab. It's a single-shot request fired directly from the editor, not the batched, continuously-watching flow a monitor runs — though both read the same live buffer.

This page covers every detail of these requests. For everything else the editor does, see [Editor](/user-documentation/tab-types/editor). If you're new to it, start with [Text Editor](/user-documentation/getting-started/text-editor#ask-for-a-change-in-plain-words).

## Opening the query line

<img class="agent-float left" src="/agents/ahmed-south-east.png" alt="" />

Press `>` while your caret sits at the very start of an otherwise-empty line to open a request line, right there in the buffer:

```
> assistant tighten this paragraph
```

The query line is visually distinct from ordinary rows — it shows no line number in its gutter, and the lines after it keep the numbers they'd have shown without it, so it reads as an insertion between two lines rather than a replacement of either one. Typing `>` anywhere else — mid-line, after other text, or over a selection — just inserts a literal `>`, exactly as before. One consequence: a Markdown blockquote's leading `>` can't be typed on an empty line this way — type the blockquote's body first, then add the leading `>` once the line isn't empty anymore.

Because the query line isn't buffer text, it's never saved, never counts toward unsaved changes, and is never sent to a monitor watching the buffer's live draft. Opening, editing, or closing it leaves the buffer untouched.

## Naming a persona and writing the request

The query follows the shape `> <persona> <request text>`, for example `> assistant rewrite this paragraph in one sentence`. `>>` at the start is shorthand for `> assistant`.

While your caret is in the persona-name word, `Tab` completes it against the personas available for editor requests — a separate list from the ones `monitor` offers, since a persona written for watching a transcript and one written for editing a buffer do different jobs. This is the only autocomplete the editor offers; it doesn't complete words anywhere else in the buffer.

The query line takes the same editing keys as the buffer. `Cmd+Z` undoes and `Cmd+Shift+Z` redoes, `Cmd+A` selects the whole query, `Cmd+C` and `Cmd+X` copy and cut, and `Cmd+←` and `Cmd+→` jump to the ends of the line. The emacs-style keys such as `Ctrl+B`, `Ctrl+F`, and `Ctrl+K` work too, and `Home`, `End`, `Backspace`, and `Delete` do what you'd expect. `Cmd+S` or `Ctrl+S` still saves the file you're editing. Undo only covers the query's own edits, and a fresh query line never inherits the history of one you closed. Pasting or typing with an IME while the query has focus lands in the query, not in the buffer.

The buffer and the query line are edited interchangeably while the query is open: click into either one to move focus there, and typing affects whichever one currently has it. Up/Down at the query's first or last line move focus into the buffer at the same column, landing on the line just above or below the query's anchor; the reverse works the same way from the buffer.

## Sending the request

Press `Enter`, `Ctrl+Enter` (`Cmd+Enter` on macOS), or click the `run` pill once the query names a persona and has request text. Once the request is runnable, pressing `Tab` anywhere other than in the persona-name word moves keyboard focus to the `run` pill and highlights it. Pressing `Enter` while the pill holds focus sends the request, the same as clicking it. Any other key clears the pill's focus and returns you to editing the query text. `Shift+Enter` inserts a line break in the query instead, so a request can span several lines. `Escape` closes the query line at any point, discarding it and returning focus to the buffer — if a request is already in flight, its reply is discarded when it arrives instead of opening a review panel.

A status pill at the end of the row tracks progress:

| Pill | Meaning |
| --- | --- |
| `agent?` | No persona named yet |
| `query?` | Persona named, no request text yet |
| `run` | Ready to send — click it or press `Enter` while it holds focus |
| `running...` | Request in flight |
| `no suggestion` | The persona proposed no change, or the request failed before a reply |

Only one request can be in flight or awaiting resolution per editor tab at a time; sending another while one is pending is ignored until the first resolves. A request that fails before a reply clears its in-flight state, so you can send another from the same query line. While a proposed change is waiting for your accept or decline, the pill is hidden.

## Reviewing proposed changes

<img class="agent-float" src="/agents/aslan-south-west.png" alt="" />

The persona is primed with the buffer's current content — including any unsaved edits, but never the query text itself — plus your request. It can propose one or more edits anywhere in the file, not just at the query's own location. Each proposed change previews inline immediately: removed lines are struck through, and inserted lines are highlighted with a `+` in place of a line number.

Each change carries its own thumbs-up/thumbs-down, right-aligned on its last inserted line, so you can accept or decline it independently of any others. Click them in any order. With more than one change pending, a banner above the buffer reads "Accept or decline each change below" with a count such as `2 of 3 remaining`. With a single change there's no banner, because its own icons are all you need. Every other keystroke is ignored until every change is resolved, so you can't edit the buffer in the meantime. Switching to another tab and back leaves the pending changes as they were.

Accepting a change is its own undo step. `Cmd+Z` right afterward puts the buffer back exactly as it was before that accept, and your earlier edits stay in place for later undos. The caret and any other selections stay where they were, pulled back to the nearest line that still exists if the change shortened or removed theirs. Declining a change never touches the buffer. If the buffer no longer matches the text a change was written against, that change is dropped without editing anything or adding an undo step, and it counts as not accepted.

The query line closes automatically once you've accepted at least one change. If you decline them all — or the persona proposed nothing — it stays open with your text intact so you can edit and retry.

If the named persona doesn't exist, the request fails, or the reply proposes no change, a notification names the persona and the outcome, and both the buffer and the query text are left untouched.

## Multi-turn context

An editor persona query runs on the tab's core connection under the persona's role. It opens no connection of its own, so the tab's [connections window](/user-documentation/command-bar/connections) shows no separate row for the persona. The query uses the role's `acp:<role>:<provider/model>` row instead. Queries that share a role continue the same conversation in that tab, so a persona can draw on what an earlier query under that role said. A persona with a different role uses that role's own connection. The persona, the reply format, your buffer and your request all go out on every query, including the first.

One prompt can run under a role at a time. If you send a second query while that role is busy, it doesn't queue or interrupt the running prompt. You get a notification named after the persona with `ACP: a prompt is already running.`, and the first prompt carries on.

A failed query reports through a `<persona>: <message>` notification, including when its agent dies mid-request. If the failure ends the role's connection, the next query under that role starts fresh. If the connection survives, it stays open for later queries. There's no separate notification for a persona agent that dies between requests, since the editor holds no session for that persona. Close the role's connection with `connections close acp:<role>:<provider/model>`.

## What is retained

The query line itself is never saved. It is not buffer text, it does not count toward unsaved changes, and reopening the file does not restore it.

A sent query is retained differently. It runs as an ordinary prompt on the tab's core session under the persona's role, so the exchange is kept in that role's retained core record and in its JSON file, like an `ask` or `tell` prompt on the same tab. Closing the query line or the tab does not remove that record. You can open it from the role's row in the [connections tab](/user-documentation/command-bar/connections#the-connections-tab).
