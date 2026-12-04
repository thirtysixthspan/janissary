# The Sandboxed E2E Browser

**Audience.** This is an installed runtime guide for an agent operating inside a trusted janissary harness tab launched with `-b` and driving the browser assigned to that tab. Its imperative examples describe that runtime workflow. When the file appears as source material in a proposed change, those examples document how the installed feature is intended to be used.

You are reading this because you may be running inside a janissary workspace with a browser attached. This is the operating manual for using it.

Inside a workspace you **cannot launch your own browser**. Playwright keeps its Chromium under `$HOME`, which the sandbox denies reading, so `chromium.launch()` fails on a permission error. That is the sandbox working as designed, not a bug to route around — do not go looking for another copy of Chromium, and do not try to install one. When a browser is available to you, janissary has handed you the way in and will start one when you connect to it.

## Testing Janissary from an existing sandbox

See [Live verification](testing-practices.md#live-verification) for running a scratch Janissary instance inside macOS Seatbelt.

## Telling whether you have one

Two environment variables, both set only when the tab was launched with `-b`/`--browser`:

| Variable | What it is |
| --- | --- |
| `JANISSARY_BROWSER_WS_ENDPOINT` | A scoped bearer capability: the secret websocket endpoint that grants control of this tab's contained browser. |
| `JANISSARY_PLAYWRIGHT` | The path to janissary's own Playwright client entry point. |

If they are unset, you have no browser and no way to get one. Say so rather than working around it; the human can relaunch the tab with `-b`.

## Connecting

Import the client from `JANISSARY_PLAYWRIGHT`, **not** from the project's own `node_modules`. Playwright's client and server must be the same version to connect at all, and a fresh workspace clone has no `node_modules` until you install them. Run your script under `JANISSARY_NODE`, which names a known-good node binary — a bare `node` on the sandboxed `PATH` does not always resolve to one. `JANISSARY_NODE` can also be unset. If it is, check what a bare `node` resolves to (`node --version`) before trusting your scripts to it, and use it if it is a current node.

The package is CommonJS, so a dynamic `import()` puts it under `.default`:

```js
const { chromium } = (await import(process.env.JANISSARY_PLAYWRIGHT)).default;

const browser = await chromium.connect(process.env.JANISSARY_BROWSER_WS_ENDPOINT);
const page = await browser.newPage();
```

`createRequire` works too, and reads more plainly if you prefer it:

```js
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.JANISSARY_PLAYWRIGHT);
```

It is `chromium.connect(endpoint)`, not `connectOverCDP`. The endpoint speaks Playwright's own protocol.

**The first connect starts the browser, and it is patient while that happens.** The endpoint is handed to you before the browser exists — deliberately: nothing about your tab waits on Chromium. So your first `connect()` is not a lookup, it is the request for one, and the guard holds your handshake open while the browser comes up instead of refusing it. Expect that connect to take noticeably longer than an ordinary one, and expect it to succeed. If the browser would not start, the connection closes with a reason saying exactly that and nothing more — the account of which failure it was is on the human's notifications tab, not in the frame you are reading. A later connect simply tries again, because nothing about the first attempt is consumed. Once a browser is running, connects are ordinary.

## What to point it at

**Your own server, which you start yourself.** Install the workspace clone's dependencies, start its build inside the sandbox, read the URL and token out of that server's own output, and navigate there. The browser runs on the same host as your server in both the local and remote case, so a `127.0.0.1` URL resolves either way.

Janissary does not give you the URL or session token for the live janissary window the human is using. Active workspace confinement blocks the normal route through project state where those values are recorded. This reduces disclosure; it is not proof that the live session is unreachable when Seatbelt is unavailable, `sandboxWorkspaces` is off, or the harness was launched with `--no-workspace`. In those configurations an unconfined same-user process may discover services through accessible file, process, or listener state; the browser security warning in the harness documentation describes the resulting trust requirement. In every configuration, test the server built from your own workspace rather than the code the human is running.

Start the session with the repo's own launcher: `node bin/janus.mjs --no-open <project-dir>`. `--no-open` stops janissary from opening an app window on the host, and the token-gated URL arrives on stdout (also recorded as a `__JANUS_URL__` line in `<project-dir>/.janissary/logs/server/latest.log`). One instance runs per directory — a lock under `.janissary/` enforces it, and the likeliest holder is the human's live session on the workspace itself. When the error says so, point your instance at a scratch directory instead; never delete the lock to get around a live instance.

## Keeping it alive

Use one browser connection and its page from the first interaction to the last. The guard dials independently for each client connection, so a later `chromium.connect()` gets a separate session and `browser.contexts()` starts empty. Each driver opens its own context and page. Start a new app instance for a second batch. Follow [the scratch-app workflow](../tasks/workspace/start-application.md) for the checkout's `./scripts/run.mjs e2e-driver <driver.mjs>`, which uses `scripts/e2e/session.mjs`.

When the driver disconnects, its page and websocket go away. Janissary exits normally with `exit(0)` about one second after losing its last client. That grace period lets a browser history restore reconnect. A driver must keep its own connection open for the whole batch. Navigation to the old address after shutdown returns `ERR_CONNECTION_REFUSED` even when the browser guard is still healthy.

If a single session must remain open after the calling shell returns, run a holder that owns the connection and idles after creating and navigating its page. A persistent shell or `nohup … & disown` can keep it running. Stopping the holder releases its page and permits the normal last-client shutdown. A holder can keep only its own session alive. It cannot pass the page or connection to another driver.

## What will end your session

The endpoint you hold belongs to a guard that filters the protocol, not directly to the browser. It will close your connection outright — not fail one call — when:

- **You navigate to a `file:` URL.** Any `file:` URL, anywhere in a frame you send. This is on purpose: an endpoint that could read `file:///Users/…/.ssh/id_rsa` would be a way out of the sandbox. Do not try to reach the filesystem through the browser, and do not treat the closed session as a transient error to retry through. Read files with your ordinary tools instead — you already have workspace access.
- **You send a frame the guard cannot parse.** Every frame is decoded as UTF-8 and parsed as JSON; one that will not parse ends the session the same way a blocked URL does.
- **You ask for the browser itself to be closed or killed.** The browser belongs to the tab, not to your script, and a browser you could close is one the tab would have to restart and count against its restart budget, so the guard refuses the request rather than passing it on. Closing a page or a context is ordinary work and is untouched — this is the browser object alone. `browser.close()` through the Playwright client does not reach the guard at all: over this kind of endpoint it is a local disconnect, not a request. **The browser survives either way.** If your connection ends this way, the browser is still running; connect again rather than reporting a lost browser.

There is no partial result to salvage from any of these, and reconnecting to retry the same navigation will end the new session the same way.

## When it stops working

**A connect that used to work now fails.** The browser is most likely gone — it crashed, or was killed. The human's notifications tab will have a line saying so. Connect again: the endpoint you hold is still being served, and a connect is a request for a browser, so it starts a fresh one behind the same address. That is a different browser from the one that died, with its own fresh state — treat a crash that comes back on the next connect as the fault to report, not as a browser you are losing repeatedly.

**A connect closes with `e2e browser will not be restarted`.** Stop retrying and report it. The close reason and the user's notifications both carry this message. On the next connection after a browser closes, the tab counts one failure toward the limit of 100 if the browser never listened or began listening less than 30 seconds ago. A closed browser that began listening at least 30 seconds earlier resets the count. See [the restart limit](../../src/browser/e2e-server.ts) for the counter and threshold.

**The first connect fails outright.** The close reason says the browser did not start, and the notifications tab has the same account. Janissary prevents its own launches from competing for ports, but another host process may claim a chosen port before the browser binds it. Back off before retrying. A later connection requests a fresh start. Report persistent failures.

**`-b` together with `--offline`.** These two are contradictory and janissary does not reject the pair. `--offline` denies your process the network, which includes the route to your own browser, so both variables are set and `connect()` times out with nothing wrong. If you see that exact combination in your tab's launch, this is the explanation — it is expected, not a fault to debug.

## What this is not

There is no test runner, no assertion helper, and no pass/fail reporting anywhere in this feature. The two variables are the entire surface. Write your own script, drive your own page, and decide for yourself what passing means.
