# Make Janissary's editor and monitor personas available in every project

**Complexity: 6/10** — ~95 added lines, 7 files, 14 requirements (p=6.52)

## Goal

Let a user ask an editor persona or start a monitor in any project without first copying persona files into it. The feature text asks that "personas in the janissary project should be available in other projects, and overridden when a persona file with the same name is present", so that "using a persona in the editor tab can depend on editor personas in janissary or overridden by project personas". Today both kinds are read only from the project's own `ai/personas/`, which `janus init` leaves empty, so outside the Janissary repository there are none.

## Requirements

1. In a project with no personas of its own, every editor persona Janissary ships can be used from the editor tab. ("personas in the janissary project should be available in other projects")
2. In a project with no personas of its own, every monitor persona Janissary ships can be started with `monitor`. (Same text)
3. When the project has a persona file with the same name and kind, the project's file is used. ("overridden when a persona file with the same name is present")
4. A project persona whose name Janissary doesn't ship is available beside Janissary's. ("can depend on editor personas in janissary or overridden by project personas")
5. When the project's file is broken (it can't be read, or its first line names no role) and Janissary ships a persona of that name and kind, the request runs with Janissary's persona and a notification says the project's file was skipped and why. (Settled answer: "Use Janissary's copy and say so")
6. Upper and lower case don't matter in a persona name, on any system: `monitor Security` starts the `security` persona, and a project's `Assistant.md` overrides Janissary's `assistant.md`. (Settled answer: "Ignore case everywhere")
7. That notification appears on every editor request and every monitor start that skips the project's file, until the file is fixed. (Settled answer: "Every time it's used")
8. A monitor started by persona name takes the spelling of the persona's file, however it was typed, so `monitor Security` starts a monitor named `security` and a later `monitor security` from the same tab is refused as already running. (Settled answer: "security, as the file is named")
9. The reply to `monitor` stays `→ Now monitoring <tab> (persona: <name>)`, with no mention of where the persona came from. (Settled answer: "No, keep the line as it is")
10. The notification reads `Using Janissary's <name> persona. ai/personas/<kind>/<file>.md was skipped: <reason>`. (Settled answer: "Name the file, the reason, and the substitute")
11. An unknown name after `monitor` replies `No persona "<name>" (looked in ai/personas/<kind>/ in this project and in Janissary).` (Settled answer: "Name both places")
12. When the project's persona folder for that kind exists but can't be read, Janissary's persona is used and the notification reads `Using Janissary's <name> persona. ai/personas/<kind>/ was skipped: it could not be read (<code>).`, as often as in requirement 7. (Settled answer: "Use Janissary's copy and say so")
13. When a project has several files of one kind whose names differ only in case, the all-lowercase one is used and is the only one listed. Nothing mentions the others. (Settled answer: "Use the all-lowercase one if there is one")
14. By default the notification raises a desktop banner and plays no sound. (Settled answer: "Desktop banner, no sound")

## Design decisions

- Build one index of effective personas per kind and use it for both listing and loading, so the two can never pick different files. It is keyed by lowercased name. Project files claim their names first, and a Janissary file is added only when its name is unclaimed. Each entry holds the name as the file spells it, its source (`project` or `janissary`), and its file path. Sources: https://docs.rs/defect-config/latest/src/defect_config/profiles.rs.html, https://raw.githubusercontent.com/langchain-ai/deepagents/354e3742e2f79c988dd9c790bd2154f15e661ee7/libs/code/deepagents_code/subagents.py, https://raw.githubusercontent.com/systemd/systemd/main/src/basic/conf-files.c, https://code.claude.com/docs/en/sub-agents
- A project file claims its name before its content is looked at, so listing stays cheap and a broken file is noticed when the persona is used. (Requirements 5 and 7)
- List the project's personas first and then Janissary's, each group by name, the order `listTasks` and `listProfileRows` use. Where the editor completes a typed prefix to the first match, this prefers the project's persona.
- Keep the spelling the directory listing returned for display and for opening the file, and use the lowercased name only for comparison. Sources: https://nodejs.org/en/learn/manipulating-files/working-with-different-filesystems, https://raw.githubusercontent.com/python/cpython/main/Lib/importlib/_bootstrap_external.py
- When none of the files in requirement 13 is all lowercase, the first in the listing's sort order is used, so the choice never varies between runs.
- "Broken" means the file can't be read or `parseRoleDirective` rejects its first line. A well-formed role that doesn't exist or has no models is an error, as today. (Preserved behavior 3)
- When Janissary's copy is broken too, the error about the project's file is the one reported. This is what happens in the Janissary repository itself, where both copies are the same file.
- A persona file that exists but can't be read, with no Janissary copy to use, is reported as `Persona "<name>" could not be read (<code>).` rather than as unknown. The same sentence is the reason in the notification.
- A persona directory that isn't there (`ENOENT` or `ENOTDIR`) counts as empty and is never mentioned. Any other failure to read the project's directory also lists nothing from it, and loading adds the notice from requirement 12. Listing never throws and never notifies, since completion calls it on every Tab press.
- `loadPersona` returns the skip notice with the persona, and the caller posts it. That keeps `src/personas.ts` free of `Managers` and lets each caller attribute the line to the right tab.
- Post the notice under a new explicit event, `persona-skipped`, from both the editor and `monitor`. `editor-suggest` means a request failed or came back empty, which isn't the case here. Like `editor-suggest`, the event has no toggle and shows even when its tab is active.

## Preserved behavior

1. **Separate kinds.** Editor and monitor personas are separate sets. `monitor` must never offer or start an editor persona, and the editor must never offer or run a monitor one. Test: `scopes personas by kind: a name under one kind is invisible to the other` in `src/personas.test.ts`.
2. **Errors in project-only personas.** When Janissary ships no persona of that name, a missing or malformed role directive gives today's error. It must not be reported as an unknown persona. Tests: `throws the exact missing-directive string` and `throws the exact malformed-directive string` in `src/personas.test.ts`.
3. **Unknown or empty roles.** A persona naming a role that doesn't exist or has no models is an error and sends nothing. Janissary's copy must not step in. Tests: `returns the unknown-role error and sends no prompt` and `returns the no-models error and sends no prompt` in `src/monitor/manager.test.ts`, and `notifies the exact unknown-role error and starts no prompt` in `src/editor-suggest/handler.test.ts`.
4. **Unknown editor personas.** The editor posts `<name>: unknown persona`. It must not send a request. Test: `notifies and returns no hunks for an unknown persona` in `src/editor-suggest/handler.test.ts`.
5. **Monitors sharing a persona.** Two monitors with different names can share a persona. Taking the file's spelling must not replace a name given explicitly. Test: `two same-persona monitors with different names both run from one owner` in `src/monitor/manager.test.ts`.
6. **The launcher's summarizer.** It uses the project's file, or Janissary's when there is none. It must not fall back when the project's file is broken. Tests: `answers the copy the application ships with when the project has none` and `refuses a project persona whose first line is not a role directive` in `src/plugins/launcher/persona.test.ts`.

## Assumptions

1. Loading reads only the directory Janissary was launched in: `src/personas.ts:25` `loadPersona(name: string, kind: PersonaKind, root: string = process.cwd())`.
2. Listing reads only that directory too: `src/personas.ts:40` `listPersonas(kind: PersonaKind, root: string = process.cwd())`.
3. The npm package ships the `ai` directory: `package.json:98` `"ai"`.
4. The editor already matches persona names without case: `src/editor-suggest/handler.ts:36` `name.toLowerCase() === params.persona.toLowerCase()`.
5. `monitor` passes the typed name on as both persona and monitor name: `src/commands/monitor.ts:24` `managers.monitor.start(tab.label, parsed.name, parsed.targets)`.
6. A monitor loads its persona after its name and targets have been checked: `src/monitor/manager.ts:49` `persona = loadPersona(personaName, 'monitor')`.
7. A new notification event doesn't compile until it is classified: `src/notifications/index.ts:80` `export const EXPLICIT_EVENTS: Record<ExplicitNotificationEvent, true>`.
8. The launcher reads its own persona without `src/personas.ts`: `src/plugins/launcher/persona.ts:22` `readPersonaBody(root: string)`.

## Existing functionality

1. `src/janissary-root.ts:11` `janissaryRoot()` names the installation directory. Use it as the default second root.
2. `src/tasks.ts:111` `listTasks` merges project and Janissary files, with the project's copy winning. Follow its parameters, `projectDir` and then `janissaryDir`, so tests can point both at scratch directories.
3. `src/persona-parsing.ts:3` `parseRoleDirective` supplies the reason for a missing or malformed role.
4. `src/error-text.ts:5` `errorCode` supplies the code for a file that can't be read.
5. `src/notifications/index.ts:207` `notify` posts the notice, and the feed already folds repeats in a row into one line with a count.

## Implementation steps

1. **Find personas in both places.** In `src/personas.ts`, add the index described above as a function taking a kind, a project directory that defaults to the working directory, and a Janissary directory that defaults to `janissaryRoot()`. Make `listPersonas` return its names. Make `loadPersona` look the name up in it without case, read that entry's file, and return the entry's spelling as `name`. Both gain the Janissary directory as a last parameter. When the project's entry is broken, try the file of the same name, without case, in Janissary's directory. If that loads, return it under the project entry's spelling with an optional `notice` holding the text from requirement 10, and if it doesn't, throw the project file's error. When the project's directory couldn't be read, return Janissary's persona with the text from requirement 12 as its `notice`. The other callers need no change for this step: the editor's request handler and `editorPersonas` in `src/controller/editor-adapter.ts`, and the `monitor` completions in `src/controller/completion.ts`, read `listPersonas` and get the new names. An unknown name throws the text from requirement 11. Update the comments in the file that say personas come from the working directory. Update `product/specs/monitoring.md` and `product/specs/editor-tab.md` with where personas come from, the override, case, and the broken-file rule. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. **Post the notice.** Add `persona-skipped` to `NotificationEventType` and `EXPLICIT_EVENTS` in `src/notifications/index.ts`, to `NOTIFICATION_ALERT_DEFAULTS` in `src/notifications/alert-defaults.ts` with the desktop banner on and the sound `none`, and to the events in `src/notifications/format.ts` whose text is the message alone. In `editorSuggest` and in `MonitorManager.start`, post the persona's `notice`, when it has one, right after loading it and before its role is checked, on the editor's tab and the owner tab respectively. Add the event to `product/specs/notifications.md` beside `editor-suggest`, in the event list and in each list of explicit events, and say that its default is a banner with no sound. Build and check with `$janissary/scripts/run.mjs check-diff`.
3. **Use the file's spelling for monitors.** In `src/commands/monitor.ts`, before starting a monitor, replace the typed name with the one from `listPersonas('monitor')` that matches it without case, or keep it when none does. Use the result for both the start call and the reply. `MonitorManager.start` keeps its parameters. State the rule in the naming section of `product/specs/monitoring.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **The notification line.** It goes through the ordinary notification surfaces, with the same style as an `editor-suggest` line and no link. For example, after the time and tab name: `Using Janissary's assistant persona. ai/personas/editor/assistant.md was skipped: Persona "assistant" has no role directive. First line must be: [//]: # role:<name>.`
2. **The unknown-persona reply.** It appears in the transcript where today's message does: `No persona "foo" (looked in ai/personas/monitor/ in this project and in Janissary).`

## Tests

In `src/personas.test.ts`, with scratch directories for both roots. Existing cases that assert an exact list pass an empty Janissary directory.

- With no project files, Janissary's personas are listed and load (requirements 1, 2).
- A project file replaces Janissary's in the list and when loaded, and a project-only persona is listed beside Janissary's, project first (requirements 3, 4).
- A project `Assistant.md` hides Janissary's `assistant.md`, and a name loads in any case and comes back as the file spells it (requirement 6).
- `Assistant.md` and `assistant.md` in one project list and load as `assistant`. `Assistant.md` and `ASSISTANT.md` always give the same one. Mock the directory listing, because a Mac disk can't hold both (requirement 13).
- A project file with no role directive, one with an empty role, and one that can't be read (a directory named `assistant.md`) each load Janissary's copy with the exact notice (requirements 5, 10).
- A project directory that exists but can't be read still lists Janissary's personas, and loading one gives the exact notice (requirement 12). Mock the directory read to fail with `EACCES`, because file permissions don't stop every user. A missing directory gives no notice.
- When both copies are broken, the project file's error is thrown. A project-only file that can't be read gives the `could not be read` error.
- Neither root having the name gives the exact message (requirement 11).
- A persona of the other kind in Janissary's directory is neither listed nor loaded (preserved behavior 1).

In `src/editor-suggest/handler.test.ts` and `src/monitor/manager.test.ts`: a persona with a notice posts `persona-skipped` on the right tab each time it is used and the request or monitor still goes ahead, and a persona without one posts nothing (requirements 5, 7, 12).

In `src/commands/monitor.test.ts`, with `listPersonas` mocked: a name typed in another case starts the monitor, and shows in the reply, as the file spells it, with no mention of origin (requirements 8, 9). An unknown name is passed on as typed.

In `src/notifications/config.test.ts`: the default alert for `persona-skipped` is a banner with no sound (requirement 14). Recording it while its tab is active needs no new test, because `src/notifications/index.test.ts` already runs that check over every key of `EXPLICIT_EVENTS`.

## Out of scope

- The launcher's summarizer persona, which already uses Janissary's copy when the project has none.
- Showing where a persona came from. The editor's grouped list belongs to `editor-ai-assist-bar.md`, which builds on the source each index entry carries.
- A command that lists personas, a command that copies one into the project, personal personas in the home directory, and hiding a Janissary persona. (Offered and declined)
- Combining a project persona with Janissary's. An override replaces the whole file.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in the running app opened on a scratch project with no `ai/personas/` files:

1. Run `monitor Security`. The reply ends `(persona: security)`, and `monitor security` is then refused as already running.
2. Open a file in an editor tab and send `> assistant add a title`. Janissary's persona answers.
3. Add `ai/personas/editor/assistant.md` with a valid role line and a distinctive instruction, and send the request again. The project's instruction is followed.
4. Delete that file's first line and send it again. Janissary's persona answers and the notification names the file and the reason.
5. Run `monitor foo`. The reply names both places.
