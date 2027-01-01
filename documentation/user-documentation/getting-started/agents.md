# Agents

<DocVideo name="use-agents" />

A harness tab runs a coding agent — Claude Code, OpenCode, or Codex — as a full-tab terminal in Janissary. Type `harness` and a tool's name in a shell tab's command bar, and the agent opens in a tab of its own, taking over the whole tab exactly as it would in a terminal.

<img class="agent-float" src="/agents/selim-south-west.png" alt="" />

That makes several agents practical at once: each works in its own tab, in its own interface, on its own copy of the project, and keeps working while you move between them. One of them can run on another machine. The video tours the whole pattern on a small taco site: opening harnesses, the workspace clone each one starts in, serving that clone and watching it change in a web tab, launching from the dialog, and coming back to each finished tab.

## Open a harness in its own tab

From a shell tab, type `harness codex` (or `harness claude`, `harness opencode`) in the command bar. A new tab opens and the harness takes it over: there is no command bar of its own, and everything you type goes straight to the harness, just as in a terminal. Switch back to the shell tab whenever you need the command bar again.

A second launch of the same harness opens beside the first, so three agents can improve the same site at once, each exactly as you left it when you come back.

See [Typing into a harness](/user-documentation/advanced-agents/harness#typing-into-a-harness) for what still works while a harness has focus, and [Labels](/user-documentation/advanced-agents/harness#labels) for naming tabs with `as` and handing over a first task with `with`.

## Work in a workspace clone

By default a harness does not work in your checkout. It starts in a workspace: a fresh, throwaway clone of the project made just for that tab. What it tries stays in the copy, and the copy is deleted when its last tab closes — so commit work you want to keep back to the project, or it goes with the clone. The plus button on the tab opens a shell in that same copy, and that shell tab shares the harness's workspace: what the harness edits is what the shell can serve, build, and test.

The copy is sandboxed, which means the operating system fences the harness in. Inside the fence it can build, test, and commit as usual; outside it, it cannot write to the rest of your home directory, read your SSH keys, or reach your cloud credentials. Add `--no-workspace` when you want a harness in your real checkout instead.

See [Workspaces](/user-documentation/advanced-agents/harness#workspaces) for the launch flags, and [Workspaced tabs](/user-documentation/advanced-agents/workspaced-agent#lifecycle) for how a clone is created and removed.

## Serve the clone and watch it change in a web tab

The sibling shell is an ordinary shell in the clone, so it can run the project's dev server (`npm run dev` in the video). Open the served address with `open` from the command bar — `open http://localhost:5173` — and the site appears in a web tab of its own. Scroll it where you like, for instance down to the list of tacos. Leave the tab there: when the harness finishes, switch back to it and the same list shows the change, because the shell tab kept serving the same workspace the harness edited.

See [Embedded web pages](/user-documentation/tab-types/web-pages) for opening and reloading web pages in Janissary tabs.

## Run harnesses side by side, including on another machine

Tabs are the unit of parallelism: Codex here, Claude Code on another Mac, OpenCode launched from the dialog, each in its own workspace clone. A harness can also run entirely on another machine: add `on` and a host name, as in `harness claude on thecandykingdom`, and a new tab opens the SSH session right there. Sign in by typing into that tab; the agent runs in a workspace on that host, with your tokens forwarded to it, and carries on while you work somewhere else.

See [Remote shells and harnesses](/user-documentation/advanced-agents/remote-agents#sign-in-through-the-tab) for what the remote host must provide, and [Workspaces are always on](/user-documentation/advanced-agents/remote-agents#workspaces-are-always-on) for the clone every remote harness gets.

## Launch from the dialog

You do not have to type the command out: type `harness` on its own in the command bar, and the New harness dialog lets you pick the harness, the model, and the effort level. Leave the model blank to use the harness's own default model, then click **Create** to launch it in a new tab. The same choices are command-line flags too, such as `--model` and `--effort`, translated for whichever harness you picked.

See [New harness dialog](/user-documentation/advanced-agents/harness#new-harness-dialog) for every field and toggle, and [Choosing a model and effort level](/user-documentation/advanced-agents/harness#choosing-a-model-and-effort-level) for how each flag reaches its harness.

## Leave them working, then come back to each tab

You do not need to watch the harnesses work. Their dots blink in the tab strip while they run, and a flag appears when one finishes and has something for you. When they are done, come back to each tab in turn: each shows its completed work in its own interface, in its own finished workspace, and none of your checkout was touched.

Permission prompts are approved automatically by default, one at a time, and each approval is recorded in your notifications — type `notifications right` to dock that feed in the right sidebar and see them there. Add `--no-auto-approve` if you would rather answer permission prompts yourself. An unattended prompt is flagged straight away, so a harness waiting on you is never silent.

See [Knowing when a harness needs you](/user-documentation/advanced-agents/harness#knowing-when-a-harness-needs-you), [Auto-approving permission prompts](/user-documentation/advanced-agents/harness#auto-approving-permission-prompts), and [Reading the tab strip](/user-documentation/in-depth/tabs#reading-the-tab-strip).

## Close tabs and play a session back

When you are done, close the tabs: everything each harness started stops with it. The sessions were recorded all along, though. Type `play opencode` (or any tab's name) in the command bar and the recording plays back in a tab of its own, whenever you want to see what a harness did. A recording holds what the harness displayed, with its timing and colors — keystrokes typed into it are not recorded as input.

See [Recordings](/user-documentation/advanced-agents/harness#recordings) for where session files live and what they contain, and [Lifecycle](/user-documentation/advanced-agents/harness#lifecycle) for what ends when a harness tab does.

## Learn more

- [Harness tabs](/user-documentation/advanced-agents/harness): typing, labels, the dialog, models, workspaces, auto-approval, browsers, and recordings, in full.
- [Workspaced tabs](/user-documentation/advanced-agents/workspaced-agent): clones, sandboxing, tokens, and lifecycle.
- [Remote shells and harnesses](/user-documentation/advanced-agents/remote-agents): running harnesses and shells on another host.
