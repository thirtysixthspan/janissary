# Read formatted Markdown in the transcript

Read ACP replies and `help` output as formatted GitHub-flavored Markdown in the transcript. You can read headings, lists, tables, task lists, fenced code blocks, blockquotes, links, and horizontal rules without leaving the tab. Everything is colored to match the transcript around it, so headings, inline and fenced code, bordered tables, lists, blockquotes, rules, and links all read as part of the app rather than as a web page dropped into it. A single newline inside a paragraph starts a new line instead of running on, so a reply that hard-wraps its own prose still comes out one line per line of the source.

<img class="agent-float" src="/agents/hakim-south-east.png" alt="" />

## See formatting after a shell answer settles

When you use `ask <prompt>`, the shell returns immediately and the answer arrives once it has settled. There is no streaming panel and no responding status. The app keeps each Markdown reply together and appends it at the current bottom of the shell output under the exact `ask <prompt>` line, so an answer still reads correctly after other commands ran in between. Multi-line lists, tables, and fenced code blocks keep their structure.

An inline periodic `monitor` posts its suggestions into the shell, and a `monitor ask <name> <question>` reply settles there as well. Both arrive as completed background replies and are rendered as Markdown, so a suggestion or an answer keeps its lists, tables, and code blocks instead of showing the markup as written.

Replies come back structured because the app asks for that before your prompt reaches the agent. Every `ask` prompt and every `tell` prompt is prefixed with an instruction to answer in GitHub-flavored Markdown, naming headings, lists, tables, and fenced code blocks. The agent's prose is rendered as Markdown because of that instruction; ordinary command output remains plain text. Automatic `db`, `browser`, and `question` activity stays plain text in the session's connection tab, where thought and tool entries start collapsed, and a click on either label toggles it. Shell output, database results, browser results, and inter-agent messages also remain plain text.

<img class="agent-float left" src="/agents/yusuf-south-west.png" alt="" />

## Read autonomous-agent activity

In an autonomous-agent monitor tab, the agent's message activity renders as Markdown. Other activity, such as commands and results, stays plain text. This is separate from the periodic `monitor` command and its suggestion feed; see [Monitoring with personas](/user-documentation/advanced-agents/monitoring).

## Read usage messages as written

A reply whose `Usage:` appears on its first non-whitespace line is shown as command text, not Markdown. The `Usage:` text does not have to start that line. A reply such as `Unknown option "--bogus". Usage: shell [name] ...` also keeps its placeholders literal, and any text before `Usage:` on that line stays as written. Angle brackets stay visible, so a placeholder such as `<path>` is not mistaken for HTML and dropped, and the whitespace around the message is kept. Indented lines after it get the same treatment, which keeps a multi-line usage message aligned:

```
Usage: notify <message>.
```

Every other reply still renders as Markdown, including legitimate inline HTML.

## Follow source locations

Regular transcript output and Markdown replies turn text like `src/app.ts:42` into a file link when the path contains `/` or `\` before the line number:

```
src/app.ts:42
```

A single click opens the file in an editor at the named line. In plain transcript output, a reference with a column, such as `src/app.ts:42:7`, is still a file link: clicking it opens the file at the named line and ignores the column. In a Markdown reply, only a reference with a single line number, such as `src/app.ts:42`, opens the editor. A value like `error:42` has no path separator, so it isn't a file link. Links beginning with `http://` or `https://` open through the app's page-opening behavior. A web address with a port, such as `http://localhost:3000`, stays a web link. A URL ending in `:42` also opens as a web page instead of a file-and-line reference. Other Markdown links keep their normal link behavior. In a shell's ACP answer, a link acts for the shell that owns the answer, as described in [Query ACP from a shell](/user-documentation/advanced-agents/acp-agent).

Color, bold, and underline styling in shell output appears while a command runs and after it finishes. A file-and-line reference in a colored shell-output line stays clickable. Terminal control sequences such as cursor movement and clearing a line are omitted from the transcript.

## Use safe links and markup

The app removes active HTML from agent output before it displays the result. Scripts and event handlers do not run. Safe Markdown links remain available, and a parse failure displays the reply as plain text.

As a reply streams in, it can hold incomplete Markdown. The app tolerates that text without running active markup, so a half-written heading or code fence stays harmless.

The `help` command is formatted Markdown. Use `help` for the command list and `help keys` for the key bindings.
