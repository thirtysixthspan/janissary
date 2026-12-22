# Pin the refusal of agent access for the parentless tts row

**Complexity: 1/10** — 0 production lines or files, 3 requirements, 2 test scenarios (p=2.96)

## Goal

Requirement 43 of `product/plans/complete/tts-command-with-elevenlabs-provider.md` promises that `tts` itself is not a native command, so `commands disable agent tts` answers `Not a native ACP command: tts.` while `commands disable agent tts text` succeeds. No test asserts the `tts` case. A later edit that adds `tts` to the native vocabulary or gives its builtin row a native tool would let an agent-access setting be saved for a row with no agent tool, and the suite would stay green. This fix adds tests at the place the refusal is produced, so the clause is pinned without changing production code.

## Requirements

1. A `commands` topic `set` action with `name: 'tts'` and `setting: 'agentAccess'` resolves to `Not a native ACP command: tts.` ("`tts` itself is not a native command, so `commands disable agent tts` answers `Not a native ACP command: tts.`").
2. In the case of requirement 1, the native command settings `edit` is never called, so no setting is written (same quote as requirement 1).
3. A `commands` topic `set` action with `name: 'tts text'`, `setting: 'agentAccess'`, and `value: false` resolves to `undefined` and leaves the `tts text` row with `agentAccess: false` and `effectiveAgentAccess: false` ("while `commands disable agent tts text` succeeds", `product/specs/application-commands.md:17`).

## Design decisions

- Test at `runTopicAction` in `src/plugins/topics.test.ts`, beside `refuses agent access for a non-native command without calling edit`, because the refusal is produced by `runCommandsTopicAction` and that test is the real (unstubbed) test of it ([Assumption 1](#assumptions)); the cases in `src/plugins/commands/activate.test.ts` only stub the text through a fixture.
- Reuse `commandsFixture()` and the existing spy-on-`edit` and snapshot assertions, matching the neighboring tests.
- Make no production change: the `tts` builtin row has no native tool and the `tts text` row does ([Assumptions 2 and 3](#assumptions)).
- Make no spec change: `product/specs/application-commands.md:17` already states both halves of the clause.

## Preserved behavior

1. Agent access for a non-native builtin such as `exit` keeps being refused without calling `edit`, pinned by `refuses agent access for a non-native command without calling edit` in `src/plugins/topics.test.ts`.
2. Agent access on another native command keeps changing, pinned by `changes agent access on a native command` in `src/plugins/topics.test.ts`.

## Assumptions

1. The refusal is returned at `src/plugins/commands-topic.ts:27–28` (`if (resolved && action.setting === 'agentAccess' && resolved.nativeTool === undefined)` and ``return Promise.resolve(`Not a native ACP command: ${resolved.name}.`)``), with `resolved` from `resolveExactApplicationCommand(action.name)` at `src/application-commands.ts:65`.
2. The parentless builtin `tts` row comes from `src/commands/forms.ts:39` (`tts: { name: 'tts', forms: ['tts'] }`).
3. The native `tts text` and `tts file` rows come from `src/plugins/roles/shared.ts:29–30` (`'tts text',` and `'tts file',` in `NATIVE_ACP_COMMANDS`).

## Existing functionality

1. `commandsFixture()` at `src/plugins/topics.test.ts:728` builds a real `NativeCommandSettingsManager` in a temp project and home, reused for both cases.
2. The refusal test at `src/plugins/topics.test.ts:839` (`const edit = vi.spyOn(settings, 'edit');`) is the pattern for requirements 1 and 2.
3. The native-success test at `src/plugins/topics.test.ts:852` (`snapshotOf(managers).commands.find(...)`) is the pattern for requirement 3.

## Implementation steps

1. In `src/plugins/topics.test.ts`, inside `describe('the commands topic source')` after `changes agent access on a native command`, add the two cases named under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/plugins/topics.test.ts`: `refuses agent access for the parentless tts row without calling edit` (requirements 1, 2) and `changes agent access on the native tts text row` (requirement 3).
- The refusal case must fail when the `nativeTool === undefined` guard at `src/plugins/commands-topic.ts:27` is bypassed: confirmed once by temporarily breaking the guard, running the file, and restoring it.

## Out of scope

- Any production change to the commands topic, the command rows, or the native vocabulary.
- The same gap for some future parentless builtin row.
- Spec, help, and documentation edits.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass. Then change `resolved.nativeTool === undefined` at `src/plugins/commands-topic.ts:27` to `resolved.name === 'exit-never'`, run `npx vitest run src/plugins/topics.test.ts`, and confirm the new refusal case fails because the result is not `Not a native ACP command: tts.` and `edit` was called; restore the file and confirm `git diff src/plugins/commands-topic.ts` is empty.
