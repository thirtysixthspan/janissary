# Bundled plugins

<img class="agent-float" src="/agents/malik-south-west.png" alt="" />

`plugins` prints one status line for each bundled tab plugin in the current transcript. It never opens a list tab or activates a plugin. It takes no arguments; anything after it reports `Usage: plugins`.

```
plugins
```

```
agent-monitor 1.0.0 api=3 state=declared
asciicast 1.0.0 api=3 state=declared
audio 1.0.0 api=3 state=declared
commands 1.0.0 api=3 state=declared
connections 1.0.0 api=3 state=declared
conversations 2.0.0 api=3 state=declared
diff 1.0.0 api=3 state=declared
hosts 1.0.0 api=3 state=declared
image 1.0.0 api=3 state=declared
launcher 1.0.0 api=3 state=declared
markdown 1.0.0 api=3 state=declared
models 1.0.0 api=3 state=declared
page 1.0.0 api=3 state=declared
pdf 1.0.0 api=3 state=declared
roles 1.0.0 api=3 state=declared
schedules 1.0.0 api=3 state=declared
scripts 1.0.0 api=3 state=declared
search 1.0.0 api=3 state=declared
sessions 1.0.0 api=3 state=declared
shell 1.0.0 api=3 state=active activation=<n>ms
sql 1.0.0 api=3 state=declared
video 1.0.0 api=3 state=declared
```

Each line names the plugin, its own version, the API version it requires, and its state. Active plugins also show their activation time; disabled plugins show the recorded reason. A plugin's own version moves independently of the app's, which is why `conversations` is on a later version than the rest. There is nothing to install, enable, or configure. These plugins are part of the app, and no plugin comes from anywhere else. This list covers the tab plugin family only. Editor plugins are a separate bundled family for shortcuts inside the editor tab. They open no tab, show no UI of their own, and do not appear in this list.

## What a plugin gives you

<img class="agent-float left" src="/agents/yusuf-south-east.png" alt="" />

A plugin owns a kind of tab and the ways you reach it. The [agent monitor](/user-documentation/advanced-agents/agent-command) opens when you add `in a tab` to an `agent` command. The bundled views also include the [image viewer](/user-documentation/tab-types/image-viewer), [markdown preview](/user-documentation/tab-types/markdown-preview), [PDF viewer](/user-documentation/tab-types/pdf-viewer), [embedded web pages](/user-documentation/tab-types/web-pages), [video player](/user-documentation/tab-types/video-player), [audio player](/user-documentation/tab-types/audio-player), [recording player](/user-documentation/tab-types/recording-player), [diff view](/user-documentation/tab-types/diff-tab), [launcher](/user-documentation/tab-types/launcher), [Models](/user-documentation/tab-types/models), [roles](/user-documentation/tab-types/roles), and [shell](/user-documentation/command-bar/shell) tabs. The [Commands tab](/user-documentation/tab-types/commands), [connections](/user-documentation/command-bar/connections) tab, [schedules](/user-documentation/automation/scheduling) and [scripts](/user-documentation/tab-types/scripts) lists, [conversation list](/user-documentation/tab-types/conversations), [sessions](/user-documentation/tab-types/sessions) list, [project search](/user-documentation/command-bar/project-search) tab, and [SQL database browser](/user-documentation/tab-types/sql-browser) are plugin tabs too. You reach file and page views with `open`, or open a plugin's own view with its command, such as `shell`, `diff`, `launcher`, `models`, `roles`, `image`, `video`, `audio`, `pdf`, `schedules`, `scripts`, `conversations`, `sessions`, `commands`, `connections`, `hosts`, `search`, or `sql`. The search tab also has a shortcut, `Cmd+Shift+F`, which runs the same `search` command you would type. Nothing about typing a command changes because a plugin is behind it. A plugin command matches its first token case-insensitively on a word boundary, so `SHELL` reaches the `shell` plugin command and a longer word does not.

Plugin tabs are live views. They aren't restored, except for remote shell tabs, which return on their existing remote PTYs. A [profile](/user-documentation/automation/profiles) can reopen most plugin tabs by reissuing the same command you would type.

## How a command answers in a plugin tab

When you run a command from a plugin tab, the plugin receives the answer as structured data as well as the usual transcript output: whether the command ran, the text it produced, whether it was a core response (the command's own output is the whole answer, so it is not shown twice), and any result the command returned. The plugin decides how to display it. Output is captured for up to 30 seconds; anything the command prints after that still reaches its transcript, but not the reply.

## What the states mean

| State | Meaning |
|---|---|
| `declared` | Known about, never started. Nothing of it has been loaded. |
| `active` | Started, because you used one of its routes or startup opened the launch `janus` tab with it. `activation=<n>ms` reports how long that took. |
| `disabled` | It broke, or its claim on a file type or command was refused. `reason=` says why. |

States last as long as the app is running. Restart the app and most plugins go back to `declared`; you start each one again the first time you use it, so a plugin you never reach costs nothing. `shell` is the exception. Startup opens the launch `janus` tab with it, so it is already `active` when you run `plugins`, and it is `active` again after a restart for the same reason.

## Limits and timeouts

A plugin switches itself off when it misses one of these time limits. It has `1000 ms` to start when you first use one of its routes, and each opener, command, and intent has `5000 ms` to finish. A handler that runs over its limit is disabled with `handler timed out after 5000 ms`. A plugin tab that has not loaded and mounted its view within five seconds of appearing is disabled with `client activation timed out after 5000 ms`. Time a handler spends waiting on a command it asked the app to run doesn't count toward its `5000 ms` limit, and the [30-second reply window](#how-a-command-answers-in-a-plugin-tab) still applies. Those timeouts are [failures](#when-a-plugin-breaks) of that plugin alone.

Two other limits refuse the one request without disabling the plugin. Each tab holds at most 256 outstanding queue receipts; taking another line is refused with the queue unchanged, and the plugin stays enabled. A plugin terminal using zsh hooks reports `Cannot start a terminal with zsh hooks: the nonce is not 32 lowercase hex characters.` when its hook nonce is malformed; no terminal starts, and the plugin stays enabled.

## When a plugin breaks

<img class="agent-float" src="/agents/tahir-south-east.png" alt="" />

A plugin that fails is switched off on its own rather than taking anything else down with it. You'll see one line in the tab you were working in, and in the [notifications](/user-documentation/tab-types/notifications) feed if it's open:

```
Tab plugin "video" disabled: <reason>.
```

Every tab that plugin owned closes with it, and further attempts to use it repeat the same reason instead of trying again. If those tabs were the only central tabs, the notifications feed opens as a core recovery surface. Every other plugin, tab, and command keeps working. Restarting the app is the only way to give a disabled plugin another chance.

A plugin refusing one bad request is a different thing and is not fatal. It reports the problem, stays on, and answers the next request normally.
