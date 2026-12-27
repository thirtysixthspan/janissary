// The frame contract shared by both ends of a remote janissary session: imported by
// `janus remote-serve` on the far side and by the local channel on this one, so there is exactly
// one definition of what may cross the wire. It carries its own version constant, checked at the
// handshake, plus the codec — newline-delimited JSON with base64 payloads, which is
// `JSON.parse`/`JSON.stringify` and `Buffer`, so it needs no module of its own.

// The contract's version, checked at the handshake. It covers what the frames *carry*, not only
// their shape: a field one end fills in and the other is expected to honor is as much a contract as
// a new frame type, because an end that merely ignores it looks healthy while doing the wrong thing.
// That is why every credential added to `provision` moved it — versions 1 through 5 were the
// contract before any token, then one per token as `githubToken`, `claudeToken`, `opencodeToken`,
// and `geminiToken` arrived as their own fields.
//
// Version 6 replaces those four fields with a single `tokens` map (see `src/project/tokens.ts`), so
// adding a credential no longer touches this file at all. It is also the one bump so far that
// changes a frame's shape rather than adding to it: a version-5 remote finds none of the fields it
// reads and provisions a workspace with no credentials whatsoever, which the same refusal covers.
// Version 7 adds workspace filesystem sessions and a per-spawn agent name.
//
// Version 8 adds the ACP family (`acp-open`/`acp-prompt`/`acp-close` out, `acp-ready`/`acp-chunk`/
// `acp-end`/`acp-error` back), which moves a remote tab's ACP client onto the far side. A
// version-7 remote recognizes none of them: it would refuse each one as an unknown frame while the
// local tab sat waiting, accepting prompts and answering nothing — precisely the "looks healthy
// while doing the wrong thing" failure this check exists to prevent.
//
// Version 9 adds the `git-pull` filesystem operation, backing the file navigator header's pull
// button. A version-8 remote refuses it as an unknown operation, so the pull fails with a clear
// error reply rather than both ends disagreeing silently about what the button does.
//
// Version 10 adds `identity` to `provision`: the git name and email of the user who opened
// janissary, which the remote is expected to install over its own machine's. This is the archetype
// of the failure the check exists for — a version-9 remote ignores the field, provisions normally,
// and silently attributes every commit the workspace makes to the ssh destination's account.
//
// Version 11 widens what `git-pull` answers with: git's own outcome summary, which the file
// navigator reports as a notifications line. A version-10 remote replies with no result at all, so
// every remote pull would report the bare fallback text while both ends looked healthy — the same
// carries-not-shape distinction the `identity` bump above is the archetype of.
//
// Version 12 adds the e2e browser: `browser` on `spawn`, which the remote acts on by starting its
// own protocol guard and confined Chromium on its own host, and a `browser-exited` frame back for
// when that browser is gone. Two changes, one bump. A version-11 remote ignores the flag and spawns
// the harness with no browser variables at all, so a `harness … on <host> -b` tab would come up
// looking healthy while every `chromium.connect` inside it failed with nothing to point at — the
// same failure the check exists for.
//
// Version 13 adds the `git-commit` filesystem operation, backing the file navigator's commit button
// and its `Commit to origin` menu entry. A version-12 remote refuses it as an unknown operation, so
// the commit fails with a clear error reply rather than both ends disagreeing silently — the same
// shape the `git-pull` bump above took. `git-commit` also carries an optional `root`: the navigator
// root's workspace-relative prefix, sent only with the whole-tree form (an empty `paths` list), so a
// navigator rooted below the workspace root stages and commits only its own subtree rather than
// everything the far side's single shared workspace root can see.
//
// Version 14 adds the attach frames — spelled `reattach` and `reattach-result` at the time, renamed
// by version 16 below — and a `session` id
// carried on the handshake, backing reconnection to a peer that outlived its transport across a
// laptop sleep. A version-13 remote has no rendezvous to answer an attach request against, so the
// handshake check above is what turns a stale far side into a clear refusal instead of an attach
// request nobody on the other end recognizes.
//
// Version 15 adds the session-state query (`session-state` out, `session-state-result` back), which
// asks a peer to describe the processes still alive in its workspace. It is what turns an accepted
// attach into tabs: a janissary that was restarted since the launch holds a record of what it
// started, but only the far side knows what is still running, and the sessions tab has to open one
// tab per surviving process rather than a single representative one. A version-14 remote recognizes
// neither frame and is refused at the handshake like any other mismatch.
//
// That check is narrower here than elsewhere, and deliberately so. An attach's handshake is written
// by the freshly started `janus remote-serve` that then relays into the parked peer (`relayPeer` in
// `./serve-detach.ts`), not by the parked peer itself — so it binds the relaying process's version,
// which is whatever is installed on the host now. Nothing in the handshake can see a peer parked
// across a remote upgrade, so each parked peer records the protocol version it speaks, and
// `relayPeer` refuses to relay into a live peer whose record carries another version or none: the
// attach reports a failure and the session stays parked. The bounded wait in `askSessionState`
// remains for a peer that accepts an attach and then never answers.
// Version 16 adds `restore` to attachment so rebuilt tabs receive retained display and transcript
// history while transport recovery does not duplicate transcript blocks already delivered. It also
// renames version 14's two frames to `attach` and `attach-result`, so the wire uses the one word the
// rest of the session vocabulary does. The rename needs no bump of its own: the handshake admits
// only an exact match, and every build that speaks the old names announces 14 or 15.
//
// Version 17 adds retained shell input and the `shell-history` frame that replays it. A remote agent
// tab's shell runs in `pipe` mode so no tty echo can corrupt its sentinel protocol, which means the
// far side only ever emits that shell's *output* — the commands were written in and never echoed
// back. A peer now retains the input it was sent for a piped process alongside the output it
// produced, and replays the pair as ordered runs when an attach is rebuilding tabs, so a restored
// agent transcript reads as commands beside their output rather than as responses alone. This is the
// carries-not-shape case the `identity` bump above is the archetype of: a version-16 peer retains no
// input, so it would answer an attach with command-less history while both ends looked healthy.
//
// Version 18 moves gate-detection, auto-approve, and busy/ready status for a remote harness tab onto
// the far side, so all three keep working while the tab is detached — replacing the old approach of
// computing them locally from relayed PTY bytes. Four changes travel together because they are one
// feature (a version-17 remote knows none of them, so a `-y` remote harness would come up silently
// unable to auto-approve at all, not merely unable to while detached):
//  - `spawn` gains `autoApprove`, telling the far side whether this harness process should inject
//    approval keystrokes at all. A version-17 remote ignores the field and injects nothing, in
//    keeping with today's split where the far side has never run gate detection.
//  - `gate-event` reports a detected/approved (or stood-down) permission gate, carrying what the
//    local `notify()` needs to reconstruct the same notification a local detector would have raised:
//    the message, the original detection time, and — inline, base64-encoded like `output` — the
//    triggering screen capture. It travels through the existing detached-peer replay buffer
//    unchanged, so one already reached while detached queues and replays exactly like `output` does.
//  - `busy-transition` reports the harness's current busy/ready state and whether the tab should be
//    marked unread. The far side discards live reports while detached. Each successful attach sends
//    one snapshot per running harness with current `busy` and `unread: false`, even at an unanswered
//    permission prompt. A ready snapshot preserves an existing badge. A busy snapshot clears it.
//    The snapshot resets duplicate suppression to that pair. Live reports then store the classifier
//    decision as the baseline. A conditional post-delivery report has an unread classifier decision
//    and can repeat a prior live decision with `unreadIfClear: true`. The near side checks its current
//    badge and preserves any existing escalation. Older readers use the wire `unread` value, which
//    is false if the decision repeats the baseline and true if it differs.
//  - `capture-request`/`capture-reply` let `harness capture <name>` ask the far side for a fresh
//    snapshot on demand — over the live channel while attached, or through a lightweight query that
//    reaches a parked peer without attaching it, while fully detached.
// A version-17 remote refuses all three new frame types as unknown, which is exactly the mismatch
// this check exists to catch before a `-y` remote harness ships silently inert.
//
// Version 19 has `provision` check the label before cloning. A label something is already running
// under on the host is refused with the new `name-in-use` frame, and so is a leftover workspace under
// that label that could not be removed (carried as `path` and `reason`). A leftover that was removed
// is reported by `workspace-ready`'s new `cleaned` field. `name-in-use` is a frame of its own rather
// than a `workspace-failed` so the local side can tell a name refusal from a clone failure: the
// first closes the placeholder at once, the second shows its error first. A version-18 remote never
// checks and never sends it, so a launch against one would land on a leftover's failed clone exactly
// as before while both ends looked healthy.
//
// Version 20 has the navigator's single-item `move` refuse to replace an existing destination unless
// the request carries the new `overwrite` flag, answering `{ conflictPaths }` instead. A version-19
// remote drops the flag and renames straight over whatever is there, so a drop into a collapsed
// folder would keep silently destroying a same-named file while both ends looked healthy.
//
// Version 21 moves settling the remote project root from startup to the first `provision` or
// `attach`, so a root that is missing or wrong reaches the local side as a structured answer instead
// of dying before the handshake. The handshake stops carrying `root`, since it is not known yet when
// the line is written. `provision` gains `origin`, the launching project's origin, so the far side
// can check it holds a clone of *this* project, and `attach` and `capture-request` gain it too, so a
// relay finds a root the launch cloned into the home directory. A new `clone-offer` asks whether to create a missing
// clone, answered by `clone-answer`; `root-refused` carries the reason a root could not be settled;
// and `workspace-ready` gains `cloned`, reporting a clone made on the way. A version-20 remote
// resolves its root before the handshake and never offers, so it is refused here like every other
// mismatch rather than failing a launch with no reason at all.
//
// Version 22 stops the frame codec re-encoding file contents. A `write-file` request's `content`
// and a `read-file` reply's `content` are base64 already — the filesystem port encodes the bytes —
// and the codec used to wrap them in a second layer, sniffing any reply result with a string
// `content` field to decide. A version-21 peer would read the single layer as double-encoded and
// hand the navigator base64 text as file contents, so it is refused here instead.
//
// Version 23 adds `browser-started`, sent when a session's e2E browser comes up and is listening, so
// the local tab's browser flag can show a browser in use rather than only an endpoint. A version-22
// remote never sends it, so the flag would never light, and a version-22 local side would refuse the
// frame as unknown.
// Version 24 makes rename overwrite consent explicit; older peers would ignore the consent flag.
//
// Version 25 extends the version-18 detection split to subscription limits: a remote harness that
// stops on a usage limit reports it and lets the client schedule the resume. Three changes travel
// together, for the same reason version 18's did — a version-24 peer knows none of them, so a remote
// codex tab would come up silently unable to auto-resume rather than visibly failing:
//  - `spawn` gains `autoResume`, telling the far side whether this harness process should watch for a
//    limit screen at all. A version-24 remote ignores the field and reports nothing.
//  - `resume-event` reports a recognized limit, carrying the reset the harness stated as the detector
//    parsed it (`ResumeReset`: a clock time, a date, or a duration), when it was seen, and — inline,
//    base64-encoded like `output` — the triggering screen capture, so the client writes the same
//    capture file a local detector would have. It travels through the existing detached-peer replay
//    buffer unchanged, so one reached while detached queues and replays exactly like `output` does.
//    The reset travels unresolved on purpose: only the client owns the clock the reset is stated in
//    and the schedule the entry belongs to.
//  - `resume-ack` answers one, telling the far side the entry has been delivered so its detector
//    re-arms. Delivery can fail indefinitely, so it cannot infer that from its own screen.
// Version 26 adds the remote user's home directory to `workspace-ready`, persisted in the session
// record so a reattach can expand `~` against the same host.
// Version 27 adds remote interactive zsh spawns and reports their marker nonce, offline mode, and
// working directory in process state so later attaches can reconstruct the same shell.
// Version 28 adds plugin PTY launch arguments and environment overrides to `spawn`; a version-27
// peer would accept the frame but silently launch with a different argv and environment.
// Version 29 adds the `change-set` filesystem operation, reading a workspace's changes against `HEAD`
// on the far side so a diff tab can show a remote workspace. A version-28 peer refuses it as unknown,
// so a remote diff against one would report a failure rather than a half-working change set — which
// is why the handshake refuses the mismatch instead.
// Version 30 resolves autonomous tasks and skills on the execution host, scopes ACP configuration
// and typed activity to a run, and acknowledges remote session release. A version-29 peer could
// accept a request without honoring its policy or confirming cleanup, so exact-version handshake
// refusal prevents silent execution and orphaned resources.
// Version 31 includes the far side's actual ACP sandbox state in `acp-ready`; a version-30 peer
// cannot report whether the remote process was confined, so exact-version refusal avoids a false
// assurance on remote agent runs.
// Version 32 carries an optional `expectedHash` on `write-file`. A version-31 remote would ignore
// it and overwrite changed remote content while both hosts appeared to complete the save normally.
// Version 33 adds the `kilo` name to the `provision` token map. A version-32 remote decodes that map
// against its own table, refuses an unknown name, and so rejects the whole frame as malformed the
// moment a Kilo key is forwarded, which fails the provisioning instead of leaving the key out.
// Version 34 adds the `search-text` filesystem operation, so a text search on a remote tab runs on
// the far side and returns only the capped matching rows instead of transferring candidate file
// contents for local matching. A version-33 remote refuses the unknown operation after the
// handshake has already passed, so the exact-version handshake rejects that pairing first.
// Version 35 adds `depth` to `provision`, so a remote workspace clone is as shallow as a local one:
// one commit of each branch for a shell, ten for a harness. A version-34 remote would drop the field
// and clone the full history while both ends looked healthy.
// Version 36 adds `resume-cancel`, which the far side sends when a limit it reported with
// `resume-event` clears before its reset, so the client withdraws the entry it scheduled the way a
// local detector cancels its own. Before it, a remote harness whose limit cleared early still had the
// resume prompt typed into it at the old reset time. A version-35 client would refuse the frame as
// unknown, and a version-35 remote never sends it, so either way the withdrawal would silently not
// happen while both ends looked healthy.
// Version 37 adds addressed ACP cancellation; the original end/error remains the provider drain barrier.
// Version 38 adds a required `source` to `change-set`, so a remote diff tab can read the staged changes
// or the most recent commit. A version-37 remote would ignore the field and answer with every change
// while the tab claimed to show only the staged ones.
// Version 39 adds an optional `sessionMeta` to `acp-open`, the ACP session `_meta` that turns a role
// session's Claude built-in tools off. A version-38 remote drops undeclared fields while decoding, so
// it would start the role session with its built-in tools on while both ends looked healthy; refusing
// the mismatch at the handshake prevents that silent exposure. An attach's handshake is answered by
// the relaying process rather than the parked peer, so a peer parked under another version is refused
// at relay time instead, by the version its peer record carries (`relayPeer` in `./serve-detach.ts`).
// The same version adds an optional `terminate` to `attach`, so that refusal does not also strand a
// parked session nobody can end: a sessions-tab terminate marks its attach, and the relay answers it
// for a peer under any version by writing only an `attach` carrying nothing but `session`, then a
// `shutdown`, and relaying nothing the local side sends (`./serve-detach-terminate.ts`). Both hosts also need the bundled ACP adapters, which the exact-version handshake already guarantees.
// Version 40 moves janissary's ACP tool loop onto the far side. `acp-run` carries the prompt and its
// per-prompt snapshot in place of `acp-prompt`, `acp-run-end` replaces `acp-end` as a run's terminal,
// and `acp-turn`, `acp-tool-request`, `acp-tool-result`, and `acp-tool-step` add turn boundaries,
// caller-tool round trips, and far-side steps; `acp-chunk` keeps carrying reply deltas. It also adds
// the read-only `read-lines` operation that backs a typed `file read` on a remote tab. A version-39
// remote would accept prompts and run no loop at all, so workspace tools would never run where the
// workspace is while both ends looked healthy; the exact-version handshake refuses that pairing. A
// peer parked under 39 is refused at relay time by its peer record, as for every earlier bump.
// Version 41 adds an optional `policy: 'tool-text'` to `write-file`, so the far side applies the
// hosted write tool's rules in its own workspace. A version-40 remote would drop the field and apply
// the editor's looser write rules while both ends looked healthy, so the mismatch is refused at the
// handshake. Version 41 also adds the `edit-file` operation, which a version-40 remote would refuse
// as unknown after the handshake had already passed, so the exact-version handshake refuses that
// pairing first.
// Version 42 adds the read-only `glob-paths` operation, so a typed `file glob` on a remote tab walks
// the remote clone rather than the local disk. A version-41 remote would refuse it as unknown after
// the handshake had already passed, so the exact-version handshake refuses that pairing first.
// Version 43 adds the read-only `grep-files` operation, so a typed `file grep` on a remote tab searches
// the remote clone rather than the local disk. A version-42 remote would refuse it as unknown after
// the handshake had already passed, so the exact-version handshake refuses that pairing first.
// Version 44 adds the `tavily` and `tinyfish` names to the `provision` token map. A version-43 remote
// decodes that map against its own table, refuses an unknown name, and so rejects the whole frame as
// malformed the moment a Tavily or TinyFish key is forwarded, which fails the provisioning instead of
// leaving the key out. The same version adds the read-only, path-free `web-search` operation, so a
// typed `web search` on a remote tab runs on the remote machine with that workspace's tokens, which
// now travel on the far side's operation context. A version-43 remote would refuse it as unknown
// after the handshake had already passed, so the exact-version handshake refuses that pairing first.
// Version 45 adds the `apply-patch` mutation, which carries a whole patch to the far side to apply in
// its own workspace. A version-44 peer would refuse it as unknown after the handshake had already
// passed, so the exact-version handshake refuses that pairing first.
// Version 46 adds the read-only, path-free `web-fetch` operation, so a typed or agent `web fetch` on a
// remote tab runs on the remote machine with that workspace's tokens and that host's network. A
// version-45 remote would refuse it as unknown after the handshake had already passed, so the
// exact-version handshake refuses that pairing first.
//
// Version 47 groups several additions under one bump rather than one per frame. It adds
// `acp-session-started`, sent as soon as the far side's `newSession` succeeds and before effort
// configuration, carrying the provider's id; `acp-ready` gains the same id as an optional field. A
// version-46 remote has no way to report an id before readiness, so an effort failure after a
// successful handshake would lose it while both ends looked healthy; the exact-version handshake
// refuses that pairing. The new frame is server-only. The same version adds the run-clone frames: a
// client `run-clone` asks for a shallow run clone to be created or released under a supplied label,
// and a server `run-clone-result` answers with its directory, nothing beyond the id, or an error.
// Both are request/reply frames, not channel notifications, so neither is admitted as a tab-level
// frame. The `acp-open` and `agent-resolve` requests each carry an optional `workspace` selector
// naming one ready run clone owned by the provisioned workspace; both fall back to the main
// workspace directory when absent. Those selectors are fields on existing request frames, not new
// frames, so they extend this comment without moving the constant or the pinned version literal; a
// further bump would break the exact-version handshake between peers of the same feature set.
// Version 48 below takes the next bump, so this group is no longer unreleased.
//
// Version 48 adds the read-only `list-directory`, `stat-path`, `path-exists`, `head-lines`, and
// `tail-lines` operations, so typed file commands on a remote tab run against the remote clone and
// answer with finished output text rather than raw navigator data. A version-47 peer would refuse
// them as unknown after the handshake had already passed, so the exact-version handshake refuses
// that pairing first.
//
// Version 49 adds the `mcp-call` and `mcp-result` frames: the far side asks the local janissary to
// execute one MCP tool call and answers with its result, both correlated by `call`. A version-48
// peer would refuse both as unknown frames only after the handshake had passed, so the exact-version
// handshake refuses that pairing first. It also adds `mcp-cancel`, keyed by the same call id, so a
// caller that abandons a question withdraws it locally instead of leaving the panel and the tab's
// queue stuck; this stays in version 49 because both peers of this feature set understand the frame.
// An optional `received: true` on that frame acknowledges a result, and an accepted attach can
// carry `mcpPending` to reconcile results whose acknowledgements were lost with the transport.
// A `session-state-result` process also reports its spawn's optional `mcp` flag, so an attach
// rebuilds the tab from the far harness's own launch rather than from the local server's state.
// The spawn's optional `memory` flag is carried the same way, as a field on the existing spawn
// frame and process state, which extends this note without moving the constant.
// Version 50 carries the remote Node-minimum refusal in the handshake and the later memory-store
// frames; the whole feature moves the protocol exactly once, here.
// Version 51 adds optional launch identity and file-tool kind to `mcp-call`, so a version-50 peer
// would drop the fields the local side needs to authorize a relayed file tool. The exact-version
// handshake refuses that pairing before any frame can be misread.
// Version 52 carries the harness's own scoped MCP credential on the spawn frame and process state,
// so a reattach can register the value the harness still holds. A version-51 peer would drop the
// field and leave that harness's file tools refused after an adopt, so the handshake refuses it.
// Version 53 adds the delegated-child projection frames: `child-created` carries the child's
// far-side process id, stable run id, title, harness name, and the caller's far-side process id;
// `child-state` carries the run id and one lifecycle edge; `child-closed` carries the run id and
// the terminal status.
// They are addressed by the process id so the caller routes them beside the child's output, and
// they carry nothing else — progress, questions, and the run's answer stay on the execution host.
// A version-52 peer would refuse all three as unknown after the handshake had passed, so the
// exact-version handshake refuses that pairing first.
// Version 54 adds the optional catalog on the `provision` frame and the `models-catalog`
// client frame carrying the local model catalog as plain JSON. A version-53 peer would drop
// them after the handshake had passed, so the exact-version handshake refuses that pairing first.
// The `child-created` frame and a `session-state-result` process also carry the delegated
// child's launch model and effort, and the role it was launched with when the run came from a
// role launch, as optional fields, which extend this note without moving the constant: a peer
// that never heard of them shows the child's tab with no such chips.
// The same two shapes also carry the child's five launch flags (`autoApprove`, `autoResume`,
// `browser`, `mcp`, and `memory`) as optional booleans, which extend this note the same way: a
// peer that never heard of them shows the child's tab with no launch flag icons, and a newer
// peer projecting a child for an older one simply leaves them out. The `child-created` frame
// also carries the child's run-clone directory as an optional field, which extends this note
// the same way: a peer that never heard of it projects the child's tab at the caller's working
// directory instead of its own workspace.
// The `filesystem-open` frame likewise carries an optional `root`: the directory the session
// serves instead of the entry workspace, which extends this note the same way — a peer that
// never heard of it opens the session at its own workspace, exactly as a session without the
// field does today. The `transcript` frame carries the optional `id` of the process whose
// session record its blocks came from the same way: a peer that never heard of it feeds the
// entry owner's transcript, exactly as a frame without the field does today, so a nested
// delegated child's transcript simply never arrives from such a peer.
// Version 55 moves no frame shape: a remote web server's `spawn` frame now names `serve-web`, which
// the far side runs as its own program found on its install `bin/`, put first on every spawn's PATH.
// A version-54 peer has neither the program nor that PATH entry, so it would pass the handshake and
// every remote `serve web` tab would close at spawn; the exact-version handshake refuses it instead.
// Version 56 adds the `elevenlabs` name to the `provision` token map. A version-55 remote decodes
// that map against its own table, refuses an unknown name, and so rejects the whole frame as
// malformed the moment an ElevenLabs key is forwarded, which fails the provisioning instead of
// leaving the key out. The same version adds the path-free `tts` mutation, which carries a parsed
// `tts` command to the far side to run `runTts` there against the session's root and merged tokens.
// A version-55 remote would refuse it as unknown after the handshake had already passed, so the
// exact-version handshake refuses that pairing first.
// The snapshot in `agent-resolve-result` also carries the task's path relative to the workspace it
// was resolved in as an optional field, which extends this note without moving the constant: a peer
// that never heard of it leaves a subagent's prompt naming the task by its absolute path.
// Version 57 carries the harness keep-alive setting on the spawn frame, on a session-state process,
// and on `child-created`, each as an optional `keepAlive` field holding the launch's interval and
// optional limit in minutes, and adds the optional `keepUnread: true` marker to `busy-transition`
// for a quiet keep-alive turn. A version-56 peer would drop the setting while running the harness
// with no keep-alive at all, and would ignore the marker and clear the local unread badge (and its
// pending idle escalation) for a turn that should leave both alone, so the exact-version handshake
// refuses that pairing first.
export const REMOTE_PROTOCOL_VERSION = 57;

// The single line that flips the channel from a raw terminal to a framed transport. Chosen so it
// cannot occur in ordinary ssh banner, motd, or authentication output.
export const HANDSHAKE_SENTINEL = '__JANUS_REMOTE__';

export type RemoteHandshake = { version: number; session?: string; refusal?: string };

// The frame shapes live in `protocol-frames.ts`; this module is the codec over them.
import { BINARY_FIELDS } from './base64-fields.js';
import { decodeKnownFrame } from './frame/decode/index.js';
import type { RemoteFrame } from './protocol-frames.js';
import { CLIENT_FRAME_TYPES, SERVER_FRAME_TYPES } from './frame/type-tables.js';

// A predicate rather than a bare membership test, so the narrowed type reaches `decodeKnownFrame`
// and its switch can be exhaustive over the union instead of over `string`.
function isRemoteFrameType(type: string): type is RemoteFrame['type'] {
  return Object.hasOwn(CLIENT_FRAME_TYPES, type) || Object.hasOwn(SERVER_FRAME_TYPES, type);
}

function encodeText(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64');
}

// Terminal bytes and rendered transcript blocks travel base64-encoded so no control byte, escape
// sequence, or embedded newline in a payload can ever be mistaken for framing. Which fields those
// are lives with the frame union; this is one pass over that declaration.
function toWire(frame: RemoteFrame): Record<string, unknown> {
  const wire: Record<string, unknown> = { ...frame };
  const fields = BINARY_FIELDS[frame.type];
  for (const field of fields) {
    const value = wire[field.field];
    if (value === undefined) continue;
    if (field.shape === 'text') wire[field.field] = encodeText(value as string);
    else if (field.shape === 'list') wire[field.field] = (value as string[]).map((item) => encodeText(item));
    else {
      const { inner } = field;
      wire[field.field] = (value as Record<string, unknown>[]).map((item) => ({
        ...item,
        [inner]: encodeText(item[inner] as string),
      }));
    }
  }
  return wire;
}

export function encodeFrame(frame: RemoteFrame): string {
  return JSON.stringify(toWire(frame));
}

// Parse one line into a frame, rejecting anything outside the union rather than ignoring it — an
// unrecognized frame means the two ends disagree about the contract, which is not a thing to
// silently skip past.
//
// A line that is not a JSON object at all is a different thing, and says so with `stray`. `ssh -t`
// folds the far side's stderr into the same tty the frames travel on, so anything the remote prints
// outside the protocol — node-pty's own write-error log among them — arrives here looking like a
// frame and is not one. That is terminal output, not a contract disagreement, and the caller is
// what decides the difference (see `RemoteChannel.dispatch`).
export function decodeFrame(line: string): RemoteFrame | { error: string; stray?: true } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return { error: `Malformed remote frame: ${line.slice(0, 80)}`, stray: true };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { error: 'Malformed remote frame: not an object.', stray: true };
  }
  const record = parsed as Record<string, unknown>;
  const type = record.type;
  if (typeof type !== 'string' || !isRemoteFrameType(type)) {
    return { error: `Unknown remote frame type "${String(type)}".` };
  }
  return decodeKnownFrame(type, record);
}

export function encodeHandshake(session?: string, refusal?: string): string {
  return `${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: REMOTE_PROTOCOL_VERSION, session, refusal })}`;
}

// Read the handshake line's payload, rejecting a protocol version this build does not speak. The
// message names both versions so it is obvious which side is behind.
export function parseHandshake(line: string): RemoteHandshake | { error: string; refused?: boolean } {
  const payload = line.slice(line.indexOf(HANDSHAKE_SENTINEL) + HANDSHAKE_SENTINEL.length).trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { error: 'Malformed remote handshake.' };
  }
  if (typeof parsed !== 'object' || parsed === null) return { error: 'Malformed remote handshake.' };
  const record = parsed as Record<string, unknown>;
  const version = typeof record.version === 'number' ? record.version : -1;
  if (version !== REMOTE_PROTOCOL_VERSION) {
    return {
      error: `Remote janissary speaks protocol version ${version}; this one speaks ${REMOTE_PROTOCOL_VERSION}. `
        + 'Update janissary so both hosts match.',
      refused: true,
    };
  }
  if (typeof record.refusal === 'string') return { error: record.refusal, refused: true };
  if (record.session !== undefined && (typeof record.session !== 'string' || !/^[a-f\d-]{36}$/.test(record.session))) {
    return { error: 'Malformed remote session id.' };
  }
  return { version, ...(typeof record.session === 'string' && { session: record.session }) };
}

// How many trailing characters of `text` must be held back because they could be the start of
// `sentinel` split across two reads. Normally zero, so pre-handshake bytes — including a
// newline-less `password:` prompt — reach the terminal the moment they arrive.
export function heldBackLength(text: string, sentinel = HANDSHAKE_SENTINEL): number {
  const most = Math.min(text.length, sentinel.length - 1);
  for (let n = most; n > 0; n--) {
    if (text.endsWith(sentinel.slice(0, n))) return n;
  }
  return 0;
}
