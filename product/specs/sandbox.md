## Sandbox

A workspaced tab (`zsh -w` / `harness -w`) confines its processes to the workspace directory
using a kernel-enforced [Seatbelt](https://en.wikipedia.org/wiki/Sandbox_(computer_security))
sandbox (`sandbox-exec`), on macOS only. `src/sandbox-profile.ts` holds the static profile text and
its table-driven carve-out/carve-in/secret-deny lists; `src/sandbox.ts` resolves the dynamic paths
(workspace, temp dir, `$HOME`, the parent repo's git objects dir, the self-binary's own directory,
the real Darwin per-user cache dir, the running installation's own `ai/`, `scripts/`, and
`security/` directories)
and wraps the spawn in `sandbox-exec -p <profile> -D … --`.

### What gets sandboxed

`sandboxSpawn(options, command, args, env)` wraps any spawn given a `workspaceDir` — the tab's
shell (`src/shell.ts`), a harness/interactive PTY (`src/pty.ts`), or an ACP agent connection
(`src/acp.ts`). It passes the command and its arguments through unchanged when there's nothing to
sandbox: no `workspaceDir`, the `sandboxWorkspaces` config toggle is off, or `sandbox-exec` isn't on
the host (non-macOS). The environment is not quite a no-op even then — it still gains the `janissary`
install root, the install's own `bin/` first on `PATH`, the project's `root` and `workspace` paths, and a workspaced spawn its credentials, none of which is a confinement concern (see
[Environment scrubbing](#environment-scrubbing)). Everything a sandboxed process itself spawns
inherits the same confinement.

A conversation's ACP agent is also confined to its own private workspace. An ordinary agent launched from the conversation's metadata row uses the same directory as its sandbox workspace. That workspace belongs to the durable conversation rather than to a tab or project clone, and closing the conversation tab or shutting down the application does not sweep it. See [[conversations]].

### Filesystem policy

Rule ordering follows Seatbelt's "last matching rule wins" semantic: broad allow → `$HOME` deny →
carve-in allows → secret denies last (so a secret path stays denied even inside a carve-in).

- **Writes** are denied everywhere except the workspace, its private temp dir, the real Darwin
  per-user cache directory (see [Known OS quirks](#known-os-quirks-and-their-carve-ins)), and a
  narrow set of harness-state carve-outs (`HOME_WRITE_CARVEOUTS` in `sandbox-profile.ts`):
  `~/.claude/projects`, `~/.claude/session-env`, `~/.claude.json`, `~/.codex`,
  `~/.config/opencode`, `~/.local/share/opencode`, `~/.local/state/opencode`, `~/.npm/_cacache`,
  `~/.cache/pip`, `~/.cache/yarn`. Never the whole `~/.claude`, `~/.cache`, or `~/.npm` — broad
  cache write access would let a sandboxed agent poison packages a non-sandboxed process later
  consumes.
- **Reads** are allowed everywhere by default (system paths, language runtimes, Homebrew all stay
  readable) except `$HOME`'s *contents*, which are denied and then carved back in
  (`HOME_READ_CARVEINS` — the write carve-outs above, plus `~/.gitconfig`, `~/.gitexcludes`,
  `~/.claude/settings.json`, `~/.config/gh/config.yml` (`gh`'s general settings, as opposed to
  `hosts.yml`, which stays denied), `~/Library/Keychains`, `~/.nvm` (nvm's loader scripts and every
  installed Node version under `versions/`), `~/.rvm` (same, for Ruby — execute needs no separate
  carve-in for either since `process-exec` is already allowed everywhere except
  `/tmp`/`/private/tmp`), the shell startup files `~/.bash_profile`, `~/.bashrc`, `~/.profile`,
  `~/.zshenv`, `~/.zprofile`, `~/.zshrc`, and `~/.zlogin` (sourced by a shell on startup — the
  interactive shell every workspaced command is launched through reads the interactive ones, and a
  login shell a user starts inside the workspace reads the rest — so the user's own `PATH` additions
  apply inside a workspace; read-only, never writable, since a sandboxed process that could edit
  them would be writing the startup script of the next shell janissary spawns), and `~/.cache/opencode/models.json` (opencode's cached provider/model
  catalog, so a workspaced opencode harness sees the same model list the non-sandboxed opencode on
  that machine has already fetched — read-only, and deliberately not a write carve-out, since a
  non-sandboxed opencode reads the same file and a writable cache would let a sandboxed process
  hand it a forged catalog; only that one file is carved in, not the rest of `~/.cache/opencode`)).
  `$HOME`'s directory **metadata** (stat/lstat) stays allowed
  everywhere, not just the carve-ins — resolving a path (`realpath`, a pre-exec `chdir`, git's
  ancestor-ownership walk) requires traversing every ancestor directory between `$HOME` and the
  workspace, and Seatbelt checks each ancestor individually rather than just the final target.
- **Dotfile symlinks**: many managed dotfiles (`.gitconfig`, …) are themselves symlinks (e.g. via a
  dotfile manager). Seatbelt evaluates an `lstat`/`readlink` of the symlink node against its literal
  path but a `read`/`open` that follows it against the resolved target, so every carve-in/deny table
  entry is expanded into **both** a literal and a fully realpath-resolved `-D` param
  (`dualParams` in `sandbox-profile.ts`) — carving in only one leaves the other operation denied.
- **Listable directories**: a directory named only so it can be listed (for example `~/.claude`)
  is carved in with an exact-path (`literal`) clause rather than a subtree (`subpath`) clause, so
  the directory node itself is listable while files inside it stay gated by their own carve-ins
  or remain denied.
- **Secrets** (`SECRET_DENY_PATHS`) are denied last, for writes as well as reads, even inside a
  carve-in: `.claude/.credentials.json`, `.local/share/opencode/auth.json`, `.ssh`, `.aws`,
  `.gnupg`, `.kube`, `.netrc`, `.config/gh/hosts.yml`, `.docker`, `.config/gcloud`, `.azure`,
  `.cargo/credentials(.toml)`, `.pypirc`, `.m2/settings.xml`, `.terraform.d`, shell/Python/Node REPL
  history files, and browser profile directories (Chrome, Firefox, Brave, Safari).
- **`.local/share/opencode/auth.json`** is the one entry whose deny does real work rather than
  backing up a denial the tables already imply. Every other entry sits outside every carve-in, so the
  top-level defaults would deny it anyway; this one is inside `.local/share/opencode`, a write
  carve-out that opencode's session database and logs need. It holds every provider credential
  opencode has been given, in plaintext, and denying it only became possible once a workspaced
  opencode harness had another route to a credential — `OPENCODE_API_KEY`, injected from
  `.janissary/opencode-token` (see [[workspaced-agent]]). The write deny exists for the same entry:
  with the read reporting `ENOENT`, a process that decided to write the file would see no
  credentials and overwrite the real ones on the host, so denying the write turns a silent clobber
  into an ordinary failure. The ChatGPT OAuth bridge supplies only the host's saved Codex login through a workspace-private authentication file, without granting access to the host's OpenCode credential store. The copy is created before workspace processes start; later launches perform read-only lookup and reject symbolic links rather than copying credentials again. If the temporary staging file used to create that copy cannot be removed, the preparation fails and the linked copy is discarded, so no second plaintext credential is left behind. Other opencode providers configured by
  `opencode auth login` rather than by an environment variable stop working inside a workspace, and
  `.janissary/opencode-token` does not substitute for it — that file supplies `OPENCODE_API_KEY`,
  which is what the OpenCode Zen and OpenCode Go providers read and nothing else. Every other
  API-key provider reads its own key from the environment, which the scrub deliberately exempts.
- **`~/Library/Keychains`** is a read carve-in, not a secret deny, despite being far more sensitive
  in principle than the other carve-ins — see [Known OS quirks](#known-os-quirks-and-their-carve-ins).
- A harness's own executable is readable, even under `$HOME` (e.g. an nvm- or
  `~/.opencode/bin`-installed binary). For ordinary harnesses whose executable resolves under
  `node_modules`, the read allowance still covers the nearest enclosing `node_modules` tree so
  package siblings remain available. Bundled Claude and Codex ACP role sessions are narrower: they
  can read the selected adapter executable and its required runtime packages, while unrelated
  sibling packages stay denied. A process reading its own executable is always safe to allow, and
  some system frameworks the process links against do exactly that for self-introspection (see
  below). A bare command name is looked up on the spawn's own `PATH`, the one the process is
  started with, so the executable carved in is the one that actually runs.
- The janissary **server's own** Node binary directory (`SERVER_NODE_DIR_L`/`SERVER_NODE_DIR_R`,
  resolved from `process.execPath` — same literal/real dual reasoning) is readable for the same
  self-introspection reason, and its path is also exposed to sandboxed processes via the
  `JANISSARY_NODE` env var (see [Environment scrubbing](#environment-scrubbing)) so a script
  running inside the sandbox can invoke a known-good `node` without depending on `PATH` resolution
  order inside that sandboxed context.
- Janissary's own **Playwright client** package directories (`PLAYWRIGHT_DIR`/`PLAYWRIGHT_CORE_DIR`)
  are readable, so a harness launched with `-b`/`--browser` can import the client Janissary hands it
  via `JANISSARY_PLAYWRIGHT` (see [End-to-end browser](#end-to-end-browser)). `playwright-core` is
  carved in separately from `playwright` rather than assumed to sit inside it: it is `playwright`'s
  only runtime dependency, and in a hoisted layout it is a sibling, so carving in the parent alone
  leaves every internal import denied. The carve-in applies to every sandboxed spawn, not only a
  `-b` one — it grants read access to two directories of Janissary's own dependency tree, which hold
  no user data, and gating it would thread a flag through every spawn path to no benefit.
- The running Janissary installation's own **`ai/` directory** (both literal and realpath-resolved,
  since a global npm install is commonly reached through a symlinked prefix) is readable. That
  directory holds the guidelines, personas, and executable task prompts that ship with the app, and
  the task picker inserts an `execute $janissary/ai/tasks/<task>.md` command for a built-in task (see
  [[task-picker]]) — without the carve-in, an installation under `$HOME` (a global npm prefix, or a
  development checkout) falls under the `$HOME` content deny and the agent is handed a file it cannot
  open. Deliberately `ai/` alone rather than the whole install root: those files are prompts written
  to be read by an agent and hold no user data. A separate executable carve-in applies when an
  executable resolves under `node_modules`. Ordinary harnesses and other ACP agents can read the
  nearest enclosing `node_modules` tree. Bundled Claude and Codex ACP role sessions can read only
  their selected adapter package and its required runtime dependency closure; unrelated sibling
  packages and the rest of the installation stay denied.
  Read-only — an agent able to write those prompts could rewrite what a later, unsandboxed run follows
  — and unconditional, for the same reason the Playwright directories are: it grants read access to
  one directory of Janissary's own, and gating it would thread a flag through every spawn path to no
  benefit.
- That same installation's **`scripts/` directory** is readable on identical terms — both forms,
  read-only, unconditional. The task prompts under `ai/` tell the agent to run
  `$janissary/scripts/run.mjs <script>` for the project's lint, test, commit, and pull-request
  steps, so the runner and the scripts it dispatches to have to be openable or the prompt names a
  command the agent cannot execute. The scripts come from the installation while acting on the
  agent's own working directory — the project — which is what makes reaching for them through
  `$janissary` correct rather than merely resolvable.
- That same installation's **`security/` directory** is readable on identical terms again
  (`JANISSARY_SECURITY_L`/`JANISSARY_SECURITY_R`). It holds `known-malicious-packages.json`, the
  supply-chain blocklist that `check-malicious-package` reads from beside its own `scripts/`
  directory, and every package-update task runs that gate before touching `node_modules/`. Without
  the carve-in the gate fails on its first read, before it checks anything. Read-only, so an agent
  cannot clear a blocked release that a later unsandboxed install would then accept.
- What the installation's **`serve-web`** runs is readable, so a web server started from a
  workspaced shell starts and serves inside the sandbox (see [[serve-web]]): the compiled server in
  `dist/serve-web/`, its source in `src/serve-web/`, the development checkout's `tsx` package with
  its runtime dependencies (`esbuild` and whichever platform package is installed), and the
  installation's `package.json` file alone, which Node reads to run the server as ES modules. Each
  is read-only and unconditional, on the same terms as the Playwright directories, and one that is
  absent, as `tsx` is from a published install, adds nothing. The launcher itself in `bin/` is
  readable as the executable's own directory. A checkout with neither `dist/serve-web/` nor its own
  `tsx` falls back to `npx tsx`, which needs the network and the npm cache, so a sandboxed server
  there fails to start. These carve-ins are enough because the server's own modules import only
  Node's built-ins and each other, and lint rejects any other import in them. `ai/`, `scripts/`, `security/`, and these are the only unconditional
  installation carve-ins. The
  separate `SELF_DIR_L`/`SELF_DIR_R` executable carve-in also exposes the nearest enclosing
  `node_modules` tree when an ordinary harness or ACP agent executable resolves inside one. Bundled
  Claude and Codex ACP role sessions do not get that tree: they read only their adapter executable
  and the packages in its runtime dependency closure, so the installation's other `node_modules`
  packages stay denied. The install root itself, a development checkout's `.janissary/`, and other
  paths stay denied unless another carve-in covers them. So a script that reaches further still fails inside a workspace: a bare
  `check-malicious-package --audit` reads the installation's own `package-lock.json`. `lint-files`
  does not reach that far: it runs the ESLint installed in the working directory's own
  `node_modules`, never the installation's, and stops with a pointer to `npm install` when the
  project has none.
- `/dev/null`, the PTY master multiplexer (`/dev/ptmx`), and tty/pty devices get their own narrow
  read/write/ioctl allow, independent of the workspace/`$HOME` rules. `/dev/ptmx` lets a
  sandboxed Janissary process allocate a PTY; its terminal slave needs `ioctl` for raw-mode termios
  and window size, which is a distinct Seatbelt operation from `file-read*`/`file-write*`.
- `/tmp` and `/private/tmp` are explicitly denied for `process-exec` — a script copied there can't
  be run, even though the directory itself is readable/writable by everything.

### IPC and system info

- `mach-lookup` is allowed broadly (needed for `securityd`/Keychain access — see below — and
  general system service lookups), except the macOS pasteboard (`com.apple.pboard`), denied last so
  a sandboxed process can't read the system clipboard.
- Sandboxed processes can read the macOS preferences service's shared-memory cache, allowing Codex to load administrator requirements and finish startup with workspace confinement active. This applies to online and offline workspaces, including remote macOS launches. Shared-memory writes and reads of unrelated shared-memory objects remain denied.
- `appleevent-send` is denied outright — no controlling other apps via Apple Events.
- `sysctl-read` is allowed — read-only system info (CPU/memory/OS-version queries, no user data).
  JS engines that JIT (Bun, which compiles the `claude`/`opencode` CLIs) probe these during startup
  via `sysctlbyname`; denied, the probe traps (`SIGTRAP`) rather than erroring, crashing the harness
  outright instead of falling back gracefully.
- Sandboxed processes can use the GPU through Metal, online and offline, so GPU tools such as
  Blender's EEVEE and Workbench renderers work inside a workspace instead of finding no device and
  crashing. Only the GPU's own user clients and the IOSurface buffers Metal allocates can be opened;
  every other IOKit service stays closed. Registry properties are readable, since Metal locates the
  GPU through them, except the machine's serial number and platform UUID, which stay unreadable.
  Metal's shader compiler, which runs as a separate system service, can write its cache into the
  process's own Metal cache folders inside the per-user cache directory, so shaders compile. A
  sandboxed process can grant that access for those folders only, never through a symlink.
- Network is allowed by default; `--offline` swaps in a profile variant that denies it.
- Setuid binaries — `ps` among them — cannot run inside the sandbox: Seatbelt refuses to execute
  one from a confined process even though `process-exec` is otherwise allowed. This is deliberately
  left in place. The only way past it is to run the binary outside the sandbox entirely, and an
  unconfined, root-owned `ps` can print the environment of every process on the machine, including
  the ambient credentials the environment scrub below keeps out of a workspace. codex's shared
  background server is the known casualty: it records itself with `ps`, so a codex harness tab runs
  without that server (see [[harness]]).

### Environment scrubbing

`scrubEnv` drops credential-shaped variables and agent-socket/credential-helper escape vectors from
the spawned process's environment before wrapping it — vectors that would otherwise bypass the
file-read denies above entirely (e.g. `SSH_AUTH_SOCK` lets a process use the user's SSH keys without
ever reading `~/.ssh`): `AWS_*`, `GITHUB_TOKEN`, `GH_TOKEN`, `NPM_TOKEN`, `DOCKER_*`, `KUBECONFIG`,
anything ending `_SECRET`/`_PASSWORD`, `SSH_AUTH_SOCK`, `GPG_AGENT_INFO`, `GNUPGHOME`,
`GIT_ASKPASS`, `GIT_CREDENTIAL_HELPER`, `KRB5CCNAME`, and the three Janissary-process-only keys: the two search provider keys, `TAVILY_API_KEY` and `TINYFISH_API_KEY`, and the ElevenLabs key, `ELEVENLABS_API_KEY`. LLM provider keys are deliberately **not**
matched — the harnesses and the ACP agent need their own credentials to function, and since
`.local/share/opencode/auth.json` became a denied secret path this is the API-key route a non-OpenCode
opencode provider has into a workspace. ChatGPT OAuth has the separate private authentication route described in [[workspaced-agent]]. The keys that matter are `ANTHROPIC_API_KEY`,
`OPENAI_API_KEY`, and for Google `GOOGLE_GENERATIVE_AI_API_KEY` — the Google spellings
`GOOGLE_API_KEY` and `GEMINI_API_KEY` pass the scrub too, but opencode reads them only when
recognizing the provider, never on a request, so neither works alone. A variable carrying the
credential *itself* crosses intact; one carrying a
*filename* does not help. `GOOGLE_APPLICATION_CREDENTIALS`, which the Vertex providers read, passes
the scrub like any other variable — so a Vertex setup looks configured from the environment's side —
but the file it names is unreadable inside the sandbox whenever it sits under `$HOME` outside a
carve-in, and its default location under `~/.config/gcloud` is an explicit secret deny. Widening that
deny to fix it would hand a workspaced tab a Google credential file, which is what the list exists
to prevent, so a Vertex-configured harness has no working route into a workspace. The two search keys
and the ElevenLabs key are matched for the opposite reason: no spawned process reads any of them,
because `web search` and `web fetch` (see [[web-search]] and [[web-fetch]]) and the `tts` command
run in the Janissary process itself, so an ambient copy is a secret a workspace cannot use. If a scoped GitHub token is configured for the project
(`.janissary/github-token`, loaded by `src/project-tokens.ts`), `GH_TOKEN` is re-added after the scrub
with that value — the one deliberate exception to "a scrubbed var never comes back": it's not the
ambient value just stripped, it's a fresh, narrowly-scoped one chosen for this workspaced spawn (see
[[workspaced-agent]]'s "GitHub authentication"). In the same case, `GH_CONFIG_DIR` is also set, to a
fresh `gh-config` directory under the workspace's private temp dir: `gh` reads
`~/.config/gh/hosts.yml` on every invocation regardless of `GH_TOKEN`, and its Go config loader
treats the sandbox's deny on that file (`SECRET_DENY_PATHS` above) as a fatal error rather than
falling back to `GH_TOKEN` — `gh auth status`/`gh api`/etc. refuse to run at all otherwise.
Redirecting `GH_CONFIG_DIR` gives `gh` a directory with a genuinely absent `hosts.yml` (real ENOENT,
no denial involved), which it handles by falling through to `GH_TOKEN` normally. Those two variables
are the only additions in this section that do not depend on isolation being active: a workspaced
tab needs its scoped credential to push whether or not the machine can confine it (see
[[workspaced-agent]]), so `GH_TOKEN` and `GH_CONFIG_DIR` are added on the pass-through path too —
where no other variable is scrubbed and nothing else about the environment is changed, apart from
the Janissary-process-only keys below. (Seatbelt's
`(with errno ...)` deny qualifier looks like a more surgical fix, but only takes effect when it's the
*sole* matching deny for that operation+path — any other unqualified deny or allow on the same path,
in either direction, wins over it regardless of rule ordering, and `hosts.yml` already falls under
the broader `$HOME`-wide read deny.) If a Claude Code subscription token is configured for the
project (`.janissary/claude-token`, loaded by `src/project-tokens.ts`), `CLAUDE_CODE_OAUTH_TOKEN` is
set to it for every workspaced spawn, on the confined and pass-through paths alike and for the same
reason the GitHub variables are — see [[workspaced-agent]]'s "Harness authentication". This one is
*not* a scrub exception, because it was never scrubbed: it is an LLM provider credential, and the
list deliberately exempts those. An ambient `CLAUDE_CODE_OAUTH_TOKEN` therefore passes through as it
always has, and a configured token simply takes precedence over it. It needs no companion variable of
the `GH_CONFIG_DIR` kind either — the harness reads its configuration from `~/.claude`, which is
already carved in. An OpenCode API key configured at `.janissary/opencode-token` (loaded by
`src/project-tokens.ts`) is set as `OPENCODE_API_KEY` on exactly the same terms, for the same
reasons: the variable the OpenCode Zen and OpenCode Go providers declare, off the scrub list as a
provider credential, and needing no companion because opencode reads its own configuration from
`~/.local/share/opencode`, likewise already carved in. A Kilo API key configured at
`.janissary/kilo-token` is set as `KILO_API_KEY` on the same terms: off the scrub list as a provider
credential, and no companion variable. A Google AI key configured at
`.janissary/gemini-token` (loaded by `src/project-tokens.ts`) is set on the same terms again, under
two variables rather than one: `GEMINI_API_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY`, both carrying the
same key. opencode reads the two at different moments — it recognizes a configured Google provider
from either, but the request itself loads the key from `GOOGLE_GENERATIVE_AI_API_KEY` alone, so a
workspace given only the first saw the provider accepted and then the first prompt fail. The token
exists at all because the Google provider's key lives in opencode's own credential store, which is a
denied secret path, so without it that provider has no route into a workspace other than the ambient
environment.

A Tavily API key configured at `.janissary/tavily-token` and a TinyFish API key configured at
`.janissary/tinyfish-token` (both read by `loadProjectTokens` in `src/project/tokens.ts`, with the
project's `.janissary/` consulted before `~/.janissary/`) belong to the Janissary process alone. Both
web commands run there rather than in a spawned process, so neither key is set in a workspaced spawn's
environment on the confined or pass-through path, and neither reaches an ACP agent inside or outside
a workspace. Both names are matched by `ENV_SCRUB_PATTERNS` in `src/sandbox/paths.ts`, so an ambient
value is removed on the confined path, and the pass-through path drops an ambient copy too even
though it scrubs nothing else. A remote tab still searches and fetches with the key: it travels in the
provisioning map and is read by the far-side Janissary process (see [[remote-server]] and
[[workspaced-agent]]).

An ElevenLabs API key configured at `.janissary/elevenlabs-token` belongs to the Janissary process
alone on the same terms. It is read the same way, project first and home second, by the `tts`
command, which runs in the Janissary process. It is never set in a workspaced spawn's environment on
either path and never reaches an ACP agent. `ELEVENLABS_API_KEY` is matched by
`ENV_SCRUB_PATTERNS`, and the pass-through path drops an ambient copy as it does the two web keys.
A remote tab's `tts` uses the key the same way: it travels in the provisioning map and is read by
the far-side Janissary process.

Four more variables are added for every workspaced spawn, carrying the git name and email of the user
who opened janissary: `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_NAME`, and
`GIT_COMMITTER_EMAIL`. Git reads these in preference to `user.name`/`user.email`, so they are what a
commit made inside a workspace is attributed to. The identity is read once at startup, by asking git
what it resolves for the project directory — the same answer a commit made there outside a workspace
would get. Both the author and the committer pair are set: git distinguishes the two, a commit an
zsh makes has no distinction to draw, and setting only the author would leave the committer
resolving from whatever config the machine happens to have. A half the identity does not have plants
no variable at all, since git reads an empty `GIT_AUTHOR_NAME` as a name rather than as an absence.
Like the credentials, this is added on the confined and pass-through paths alike, and for a stronger
reason: locally the sandbox already carves in `~/.gitconfig`, so the identity was never in doubt, but
a remote workspace runs as whatever account the ssh destination resolved to and would otherwise
attribute an agent's commits to that account — or fail outright where it has no identity configured.
The four are not on the scrub list: they carry a name and an email address, not a credential, and
scrubbing them is precisely what this exists to avoid. See [[remote-server]] for how the identity
reaches a remote machine. `TMPDIR` is overridden to the workspace's private temp dir
(`<workspace>.tmp`) regardless of what the caller passed in. `TMPPREFIX` is overridden on the same
terms, to a `zsh` prefix inside that directory: zsh ignores `TMPDIR` for the temp files behind
heredocs, here-strings, and `=(...)` substitutions, and its default prefix, `/tmp/zsh`, is not
writable from inside, so without the override every zsh heredoc in a workspace would fail.
`JANISSARY_NODE` is added, set to
`process.execPath` — the absolute path of the Node binary running the janissary server itself —
so a script inside the sandbox (e.g. a project's own `.claude/settings.json` hook) can invoke a
known-good `node` directly instead of relying on a bare `node` resolving correctly via `PATH` in
whatever context spawned it. `janissary` is added too, set to the install root of the janissary that
spawned the process, so the `execute $janissary/ai/tasks/<task>.md` command the task picker inserts
resolves for the agent that receives it (see [[task-picker]] for why that command names a variable
rather than a path, and why this one name is lower case). Unlike every other variable here it is set
on every spawn, not only a workspaced one — the picker inserts the same command whatever kind of tab
it is populating, so a tab that could not expand it would be worse off than one handed a fixed path,
and the value is a path to janissary's own code rather than anything that needs protecting. The e2e
browser child is the exception, taking an environment allowlist rather than the scrub; it runs no
zsh and no task.

Every spawn, workspaced or not and local or remote, also has the installation's own `bin/` directory put first on its `PATH`, with the rest of the inherited `PATH` kept in order and the entry never repeated (`/usr/bin:/bin` follows it when the spawn has no `PATH`), so a command Janissary starts by name, such as the `serve-web` behind a web server tab, is that installation's own copy, even in a development checkout that was never installed or linked. Because that directory takes precedence over every later `PATH` entry, it holds only the commands the package itself declares, so it never stands in for a system command such as `git` or `node`.

These same launches receive `root` set to the project directory and `workspace` set to the directory containing its workspace clones, so `$workspace/<name>` expands to the named clone's actual path. The values come from the project on the spawning host and replace stale inherited values. They remain available when workspace isolation is disabled and on non-workspaced launches. Before project initialization they use the current working directory as the root. The dedicated test browser receives neither variable. See [[root-path]].

These same launches also receive `JANISSARY_DEMOS_REPOSITORY` set to the valid `demos.repository` setting loaded at launch on the spawning host (see [[application-config]]), exactly as written and overriding any inherited value, so a sandboxed tab need not read the main checkout's config file. When no valid setting is loaded, the variable is removed rather than inherited, so a stale value from another session never applies. A changed setting therefore takes effect only for spawns after the next launch, and a remote tab uses the remote host's own setting. The dedicated test browser receives neither this variable nor `root`/`workspace`.

A tab launched with `-b`/`--browser` additionally gets
`JANISSARY_PLAYWRIGHT`, the path to Janissary's own Playwright client, and
`JANISSARY_BROWSER_WS_ENDPOINT`, the endpoint of the guard in front of that tab's browser (see
[End-to-end browser](#end-to-end-browser)). Both name paths and ports on the machine the harness
runs on, so a remote launch builds its own pair on the far side rather than being handed these.
`JANISSARY_PLAYWRIGHT` is a non-secret filesystem path. `JANISSARY_BROWSER_WS_ENDPOINT` is a scoped
bearer capability: its unguessable path authorizes control of the one contained browser it names.
That narrower scope does not make the value non-secret; it must be protected from other processes
and users that should not control that browser.

### Known OS quirks and their carve-ins

Two macOS behaviors don't fit the tidy "deny `$HOME`, carve in what's needed" model and needed
dedicated handling:

- **Self-binary introspection.** A framework a harness links against may reopen the harness's own
  executable file (and its containing directory) for introspection — notably Keychain's
  `SecItemCopyMatching`, which calls `CFBundleGetMainBundle` to determine code identity for ACL
  matching. Without the `SELF_DIR_L`/`SELF_DIR_R` carve-in, a harness binary installed under `$HOME`
  (nvm, `~/.opencode/bin`, …) can't complete that self-read, and the Keychain call fails silently —
  the harness reports "not logged in" with no permission error to explain why. Because a PTY-backed
  tab always spawns the command through a shell, `sandboxSpawn`'s own `command` argument is always the
  shell, never the harness binary — `pty.ts` passes the real program name through explicitly as
  `SandboxOptions.selfBinaryHint` so the profile carves in the right directory.
- **The real Darwin per-user cache directory.** `confstr(3)`'s `_CS_DARWIN_USER_CACHE_DIR` — a
  fixed, per-user, kernel-assigned path (`/var/folders/<hash>/<hash2>/C/`) — is looked up directly
  by system frameworks, bypassing the `TMPDIR` override entirely. Security.framework's legacy
  CDSA/MDS subsystem (still exercised by `SecItemCopyMatching` on some macOS versions) locks
  `.../C/mds/mds.lock` on every Keychain query; denied, the lock acquisition fails and the query
  returns "not found" rather than erroring — again surfacing as a silent "not logged in". `sandbox.ts`
  resolves this path once (via `getconf DARWIN_USER_CACHE_DIR`, cached for the process's life) and
  carves in **only** the `C/` (cache) subtree for writes — deliberately not its `T/` (temp) sibling,
  which is what `os.tmpdir()`-based scratch paths resolve to; carving in the shared parent of both
  would let a sandboxed process write anywhere a plain `mktemp` call lands, defeating the
  outside-the-workspace write deny.
- **`~/Library/Keychains` as a read carve-in.** Even "modern" Keychain Services calls
  (`SecItemCopyMatching`) fall through to the same legacy CDSA/MDS implementation, which reads the
  keychain database file directly rather than only talking to `securityd` over IPC. Denying that
  read (its natural home would be `SECRET_DENY_PATHS`, alongside `.ssh`/`.aws`/etc.) blocks every
  keychain lookup a sandboxed process makes, including a harness's own OAuth credential. The
  database stays encrypted and per-item ACL-enforced by `securityd` regardless of raw file
  readability, so this doesn't hand out plaintext secrets — but it is a materially larger read
  surface than the other carve-ins, kept as a deliberate trade-off documented inline in
  `sandbox-profile.ts` rather than silently folded in with the others.
- **Keychain database *writes* for token refresh.** When a harness's OAuth access token expires
  mid-session it refreshes the token and persists the new one back into the Keychain — a *write* to
  a keychain database file, which the top-level write deny would otherwise block silently, leaving
  the stale expired token in place so the provider returns `401` ("Please run /login") after an
  extended run. Two narrow write carve-outs cover the databases a refreshed credential can land in:
  the file-based login keychain (`~/Library/Keychains/login.keychain-db`) and the data-protection
  keychain (`~/Library/Keychains/<UUID>/keychain-2.db`), where modern Keychain Services persists a
  generic-password item on current macOS. Both also cover each database's atomic-write temp sibling
  and SQLite sidecars (`-wal`/`-shm`/`-journal`). The carve-outs are deliberately limited to the
  keychain database files themselves, never the whole `~/Library/Keychains` subtree — the databases
  stay encrypted and `securityd`-ACL-enforced regardless of raw file writability, the same trade-off
  the read carve-in above rests on.
- **The harness CLI's own scratchpad directory.** Claude Code (and presumably other harness CLIs)
  creates a per-project/session scratch directory under a fixed, UID-keyed path,
  `/private/tmp/claude-<uid>/`, before running any tool call — including a plain shell command.
  This path is outside `$HOME`, outside the workspace-local `TMPDIR` override, and outside the
  Darwin cache dir carve-in above, so without carving it in, **every** tool invocation inside a
  sandboxed harness session fails at that housekeeping step, before the tool's own command ever
  runs — the harness reports an EPERM/`mkdir` failure with no indication that a shell command was
  even attempted. `sandbox.ts` resolves this once as `CLAUDE_SCRATCH_DIR` (`/private/tmp/claude-<uid>`,
  from `process.getuid()`, cached for the process's life) and carves in write access for it —
  reads already work via the broad file-read* allow, same as the Darwin cache dir.

### End-to-end browser

A harness launched with `-b`/`--browser` (see Harness Tab) gets a headless Chromium it can drive.
That browser is contained by two independent layers, because neither is sufficient alone. The
containment does not wait for it: the guard is listening from the moment the tab launches, and the
Chromium behind it is started by the harness's first connection to the endpoint it was handed.

**The protocol guard.** The endpoint the harness is handed does not belong to the browser; it
belongs to a Janissary process in front of it. The guard relays browser-control traffic in both
directions and inspects every frame, in both text and binary form, by decoding it as UTF-8 and
parsing it as JSON. A frame from the harness naming a `file:` URL anywhere ends the session, as does
a reply from the browser whose navigation-result fields hold one, as does any frame that will not
parse at all. Ending the session means the connection is closed outright rather than one call
failing, so there is no partial read to salvage. Matching is on parsed values, not a text search, so
a `file:` URL written with JSON escapes is caught, and the scheme is compared after the same
normalization a browser's own URL parser applies — ASCII tabs and newlines removed throughout, then
leading controls and spaces trimmed — so a scheme padded or split by those characters names the same
thing to the guard as it does to the browser. Ordinary page content that merely mentions
`file://` relays through untouched. The guard listens on loopback only and accepts connections on
one unguessable path; the browser's own address behind it is not handed to the harness, and the guard
asks for the live upstream on each client rather than pairing one at startup, so the published
endpoint can outlive every browser behind it without ever being republished. That private address
itself is one fixed value for as long as the tab is open: a browser that dies and is replaced is a
different process behind the same address.

A frame from the harness asking the browser itself to close, or to be killed, ends the session the
same way. The browser belongs to the tab rather than to the guest driving it, and a browser a script
could close is one the tab would have to restart and count against its restart budget (see
`harness.md`), so a teardown request is refused in front of it rather than passed to it. The
request is identified by the object it names, not by the word: closing a page or a browser context is
ordinary work and relays through untouched. The refusal reaches the client as a closed connection,
which is what a client library already turns a browser close into over this kind of endpoint, so a
script that asks for one ends its own session and leaves the tab's browser running. The browser's own
close event travels the other way and is never refused — a client is always told when its browser has
actually died.

Playwright releases before 1.66 also publish their own WebSocket path through an unauthenticated
discovery route on the browser's private loopback port. Janissary installs a later release, but its
declared range still allows the earlier ones, so it doesn't rely on the route being gone. Every
browser binds that port inside one small reserved band, ports 32512 through 32767, and the harness
profile denies outbound connections to the whole band after its general network rule. So for a workspaced harness that Seatbelt actually confines, the
guard is the only transport route to a browser — not just to its own tab's browser, but to every
browser on the machine. The deny applies to every confined workspaced spawn, whether or not that tab
asked for a browser at all, since a harness without one would otherwise be free to reach every
browser the others own. It names the band rather than any particular port, so it also covers a
browser started after that harness was already running. The guard's port is drawn from the dynamic
port range, outside the band, and stays reachable, as does every other destination the workspace
policy allows.

The band is what makes that boundary static, and it costs two things. It caps how many browsers can
run at once: a launch that finds no free port in it fails and is reported on the tab rather than
quietly binding a port outside the band. And a loopback service a harness starts on a port inside the
band is unreachable from that harness. That is why the band sits just below every common operating
system's dynamic port range (Linux from 32768, macOS and Windows from 49152), never inside one. A
process that listens on a port the operating system picks for it, such as opencode's private server
or an MCP server a harness starts, always gets a port outside the band, so a confined harness can
always connect to its own listeners. The band is also clear of the ports local development servers
conventionally use.

Both ends of that private hop are pinned to one loopback address rather than resolved by name, and
the endpoint the harness receives names the same one. A host that answers `localhost` with an IPv6
address first therefore cannot leave the browser listening on one loopback family while the guard
dials the other — a split that would present as a browser that starts, stays alive, reports no
failure, and is unreachable.

What the guard does not see is a server-initiated redirect that lands on a `file:` URL. That gap is
what the second layer exists to make harmless.

**The browser's own sandbox.** The browser process runs under its own Seatbelt profile — deliberately
not the harness profile, whose carve-ins (`~/Library/Keychains`, `~/.claude`, `~/.codex`, opencode's
state directory) are close to an inventory of what an escape would want. A browser needs none of
them. Its profile denies everything by default, allows reads broadly outside `$HOME`, denies `$HOME`'s
contents, and carves back in only what the process cannot start without: the Chromium application
bundle, the Node binary's directory, and Janissary's own runtime — its dependencies, the code tree
being run, its Playwright packages, and its manifest and compiler configuration as individual files.
Janissary's installation directory is deliberately *not* carved in as a whole, because in a
development install that directory is the project itself. Inside those carve-ins the project's own
state directory is denied again: its stored provider tokens, the server log carrying the running
instance's URL and session token, and every other tab's workspace clone. That denial is a rule of its
own rather than merely an absent carve-in, so it holds for an installation outside `$HOME`, where
reads are otherwise broadly allowed. The browser's own scratch directory is allowed back after it,
since it lives inside the denied directory. It may
write only inside its own scratch directory, that directory's temp sibling, and the Darwin per-user
cache. Networking, POSIX shared memory, IOKit property reads, and `sysctl-read` are allowed, since
Chromium fails to start rather than degrading without them. The browser process also checks one
bootstrap service in — Chromium's per-pid mach-port rendezvous endpoint, which its helper processes
dial during startup — and that registration is narrowed by name to the service the bundled Chrome for
Testing publishes, because an unqualified registration right would let the process impersonate any
service in the same bootstrap namespace.

That scratch directory is created fresh and empty for each `-b` tab, is never a clone of the
project, and is removed when the tab closes. The browser child uses it as its working directory, so
runtime startup never depends on read access to the Janissary server's working directory. The
minimal browser profile grants exact-file reads to the bundled agent-name and harness-model
catalogs loaded by Janissary's source entry, without granting the installation root. The scratch
directory holds the browser's profile and downloads — the profile and Chromium's own temp
directories, its ProcessSingleton socket directory included, in the temp sibling — so a `file:` read
that got past the guard finds a disposable directory with nothing in it — and cannot reach the code
under test, which the browser has no reason to read.

**What the browser is given.** The browser process does not inherit a filtered copy of the Janissary
server's environment the way a harness does. It is given a named, minimal set of variables — enough
to start and to find its own browser binary, its scratch temp directory, and the locale — and
nothing else crosses. The temp directory is named twice: `TMPDIR` for the Playwright side, which
creates the browser profile under it, and `MAC_CHROMIUM_TMPDIR` for Chromium's own temp
directories, because Chromium's macOS temp-dir resolution ignores `TMPDIR` entirely and would
otherwise fall back to the real per-user temp directory the sandbox denies. It receives none of the
project's configured credentials, none of the ambient
provider keys a harness is deliberately allowed to keep, no agent socket, and not the user's git
identity. Unlike the confinement below, this holds on every host: a machine that cannot sandbox the
browser is a reason to give it less, not more.

Each browser's directory belongs to that browser alone. It is allocated by creating it, so a
directory that already exists is never taken over, and it is never a workspace a tab could also be
using: two tabs, two browsers, or two sessions sharing one name still get separate directories, and
closing any one of them removes only the directory it created. A tab label decorates the name so a
directory listing says which tab a browser belongs to; it does not decide the location.

Chromium refuses to initialize its own internal sandbox inside an outer one, so a confined Chromium
runs with that internal sandbox off. This costs nothing that was not already given up: Playwright
defaults it off, and every Chromium Janissary launches today already runs that way with nothing
around it. The outer profile is a strict improvement on that.

**Where confinement does not apply.** On a host without Seatbelt, or with `sandboxWorkspaces` off,
the browser itself starts unconfined and no policy prevents any harness from reaching its private
port. Janissary still hands out only the guard endpoint, but a process that learns the browser's
private path can bypass the guard. A Playwright release before 1.66 tells it to any process that
scans loopback, and any release leaves it readable in the browser process's environment to other
processes of the same user.

A `--no-workspace` launch is a different and narrower case. Whether the browser is confined is
decided from the browser's own scratch directory, not from the workspace of the tab that asked for
it, so on a host that can confine anything the browser still runs under its full profile even when
the harness has no workspace. What is missing there is the harness-side deny: a harness without a
workspace is not wrapped at all, so the port-band rule never applies to it and it can reach every
browser on the machine, its own and every other tab's.

In all three cases the scratch directory is still created and the browser still receives its minimal
environment, so writes stay tidy and server credentials stay withheld. This is the same host
asymmetry a workspaced tab already has on a non-macOS host, now stated as a limit of the browser
boundary rather than a guarantee the guard cannot enforce by itself.

An operator wanting a third layer can apply Chromium's enterprise `URLBlocklist` policy with
`file://*` on the host. It is the only control that lives inside the browser process where a client
cannot reach it. Janissary does not apply it: a mandatory policy needs admin-installed managed
preferences per host and applies to the whole browser installation rather than to one tab.

### Practical consequences

No global installs, no reading sibling workspaces/other repos/dotfiles outside the carve-ins above.
`git commit`/`fetch`/`pull`, `npm install`, builds, and venvs inside the workspace all work normally,
as does logging in and running a harness (`claude`, `opencode`) that needs its Keychain-stored
credential. The workspace's `origin` is HTTPS and points at GitHub directly (not the local root
repo), so `git push` and `gh` (PR create/merge) work from inside the sandbox too, **if** a scoped
GitHub token is configured (see [[workspaced-agent]]) — without one, those still fail, since `.ssh`
and `SSH_AUTH_SOCK` are denied/scrubbed and there's no other credential path in.

### Configuration and availability

Isolation is on by default (`sandboxWorkspaces: true` in `.janissary/config.json`); set it to
`false` to disable it (e.g. on a non-macOS host, or if a particular harness misbehaves under it).
`sandboxAvailable()` additionally requires `darwin` and `/usr/bin/sandbox-exec` to exist — cached
after the first check. `sandboxNotice()` returns a one-line explanation (`workspace isolation off:
sandboxWorkspaces disabled in config` / `workspace isolation off: sandbox-exec unavailable`) when a
workspaced tab is created and isolation isn't actually active; the caller appends it to that tab's
transcript. `--offline` (independent of the config toggle) swaps in `SANDBOX_PROFILE_OFFLINE`, which
denies `network*` instead of allowing it.

### ACP without a workspace clone

ACP sessions always supply a confinement directory: the workspace clone when present, otherwise the session working directory. Ordinary sessions allocate private scratch inside the project runtime directory instead of a sibling of the project; temporary files and private OAuth copies share that scratch directory. It is removed when the ACP subprocess exits or fails to start. The existing platform, configuration, network, and harness carve-out rules apply.
