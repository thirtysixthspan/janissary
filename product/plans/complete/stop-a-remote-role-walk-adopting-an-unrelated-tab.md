# Stop a remote role walk from adopting an unrelated same-harness tab as its name-refusal replacement

**Complexity: 3/10** — ~15 added production lines, 2 files, 5 requirements, 3 scenarios, 1 new unit (p=4.44)

## Goal

When a remote interactive role attempt tab vanishes before it is ready, the walk driver currently re-acquires the first harness tab with the entry's harness name that was absent when the attempt opened. An unrelated same-harness tab opened in the meantime — a manual launch or another walk's attempt — can therefore be taken for the relaunched attempt tab, then watched, prompted, and closed as this walk's attempt, and can receive the walk's withheld prompt or be closed as its advance. This change adopts a replacement only when exactly one absent tab uniquely matches this attempt — its harness payload model equals the current entry's model and its remote target matches the walk's resolved remote address — and otherwise keeps today's settled-silent exit ending. The backlog entry that asks for this reads: "Stop a remote role walk from adopting an unrelated same-harness tab as its name-refusal replacement."

## Requirements

1. A remote attempt that vanishes before ready re-acquires a replacement tab only when there is exactly one qualifying candidate: a harness tab, other than the attempt's own label, that was absent when the attempt opened, whose harness name equals the current entry's harness, whose harness payload model equals the current entry's model, and whose remote target address equals the walk's resolved remote address.
2. When an unrelated same-harness tab opened after the attempt, with a different or absent model, stands in the tab list before the genuine name-refusal relaunch tab, the walk adopts the relaunch tab instead of the unrelated tab, and the walk then proceeds and exhausts with the same entry ledger account as without the unrelated tab.
3. When the attempt tab is closed by the person before ready and only an unrelated same-harness tab with a different or absent model is new since the attempt opened, the walk adopts nothing, opens nothing further, posts nothing, and leaves the unrelated tab open and unwatched.
4. When no candidate qualifies, or more than one candidate qualifies, the walk keeps today's behavior for a vanished remote attempt with no replacement: it reports the exit ending and settles silently, without guessing between candidates.
5. The adopted branch carries a note that a same-model, same-remote manual tab can still be adopted when it is the unique qualifying candidate; narrowing that residue would require the manager's relaunch path to name its tab, which is out of scope here.

## Design decisions

- Replace the `.find` first-match search in `tickWalk` in `src/harness/role-tab-walk.ts` with a collection of every candidate absent at attempt open, filtered to tabs matching this attempt by harness name, entry model, and resolved remote address, adopting a candidate only when the filtered collection has exactly one tab. Qualifying is therefore uniqueness after the model and remote filters, so a non-matching unrelated tab never blocks adoption of the unique genuine relaunch.
- Put the pure candidate selection in a new helper in `src/harness/role-tab-attempt.ts`, the pure half of the tab driver, taking the tab list, the attempt label, the known-labels baseline, the current entry, and the walk's remote address, and returning the unique qualifying tab or `undefined`. `tickWalk` keeps its remote-and-not-ready gating and its adopt-or-report-exit handling unchanged.
- Keep the manual tab's model test exact: a candidate whose harness payload model differs from the entry model, or is absent, does not qualify, mirroring the launch `buildRoleAttemptLaunch` assembled for the opener from the entry model and the walk's remote address.
- Keep the replacement remote test exact against the resolved address recorded on a tab: the tab's remote target `address` must equal the walk's `RemoteAddress.address`, which is the concrete address `spawnTab` records for a remote relaunch of the same launch.
- Leave `src/harness/manager.ts` and its relaunch path unchanged: the manager gains no tab-naming mechanism in this fix, and the residual unique-same-model risk is documented beside the adopted branch.

## Preserved behavior

1. A genuine remote name-refusal relaunch is still re-acquired, the walk advances once on a limit, and exhaustion posts the same account and launch-refused notification. The regression that must never occur is a genuine relaunch tab, carrying the entry model on the walk's remote address, no longer being adopted. Representative existing test: `walks remote attempts resolved locally, re-acquires after a name refusal, and advances once on a limit` in `src/harness/manager.test.ts`.
2. A person closing a local attempt tab still stops the walk silently, opening and posting nothing. The regression that must never occur is the remote replacement search leaking into local walks. Representative existing test: `stops the walk when the person closes the attempt tab, opening and posting nothing` in `src/harness/manager.test.ts`.
3. An attempt tab left in exited status still settles silently with no further watching. The regression that must never occur is an exited remote attempt being treated as a name-refusal relaunch after ready. Representative existing test: `settles silently when the attempt tab is left in exited status, watching it no further` in `src/harness/manager.test.ts`.
4. A vanished attempt with no qualifying replacement still reports the exit ending through the walker rather than posting a new account. The regression that must never occur is a no-candidate ending opening the next entry or posting an exhaustion account. Representative existing test: `ends silently on an unexplained exit before commit, opening and posting nothing` in `src/harness/manager.test.ts`.

## Assumptions

1. The current replacement search takes the first absent same-harness tab: `src/harness/role-tab-walk.ts:152` — `!walk.knownLabels.has(t.label))` ends a `.find` over `t.view === 'harness' && t.harness?.name === entry.harness` at line 151.
2. The baseline for "absent when the attempt opened" is captured before the attempt opens: `src/harness/role-tab-walk.ts:125` — `walk.knownLabels = new Set(this.managers.tab.tabs.map((t) => t.label));`.
3. The attempt launch the relaunch repeats carries the entry model and the walk's remote address: `src/harness/role-tab-attempt.ts:94` — `model: entry.model,` and line 96 spreads `remote` into the launch returned by `buildRoleAttemptLaunch`.
4. A spawned tab records that model on its harness payload and its remote address on its remote target: `src/harness/tab-spawn.ts:75` — `if (model !== undefined) harness.model = model;` and `src/harness/tab-spawn.ts:95` — `if (remote) tab.remote = { address: remote.address, host: remote.host };`.
5. The entry model is always present while a tab's harness model is optional: `src/harness/delegation/role-walk.ts:8` — `model: string;` in `RoleWalkEntry`, against `src/tab/types.ts:69` — `model?: string;` in `HarnessView`; an absent tab model therefore never equals the entry model.
6. The walk file is at the counted-line limit, so the selection logic cannot be added there: `eslint.config.mjs:62` — `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`; `src/harness/role-tab-walk.ts` counts 199 such lines, while `src/harness/role-tab-attempt.ts` counts 78.
7. `src/harness/manager.ts` is also at the limit and is not edited: `openRoleAttempt` at `src/harness/manager.ts:249` snapshots labels around the ordinary `open`, and a name refusal with no new label is captured at `open`'s existing `onRefused` site.

## Existing functionality

1. `tickWalk` in `src/harness/role-tab-walk.ts:135` already gates replacement re-acquisition to remote walks whose attempt has not been seen ready, and on no replacement already disposes the reader and reports `{ kind: 'exit', error: CHILD_EXITED_REASON }`; only the candidate selection changes.
2. `buildRoleAttemptLaunch` in `src/harness/role-tab-attempt.ts:82` already assembles the per-entry launch from the entry harness, model, effort, and the walk's remote address; the helper's match criteria mirror that launch.
3. `HarnessTabSpawn.spawnTab` in `src/harness/tab-spawn.ts:71` already records the launch model on the harness payload and the resolved remote address on the tab, for the original placeholder and for a name-refusal relaunch alike, so a genuine relaunch carries both match facts from creation.
4. The remote scenario in `src/harness/manager.test.ts:2417` already drives the full refusal sequence — attempt open, `onNameRefused`, relaunch under the next free label, ready, a limit for each entry, and the exhaustion account — so extending it with an unrelated tab inserted before the relaunch reuses its handlers and reader setup.

## Implementation steps

1. Extend the remote scenario in `src/harness/manager.test.ts`: after the role attempt opens and before its name refusal is answered, open a manual same-harness remote tab with no model through the same mocked remote channel, capture the attempt's handlers before that manual open replaces them, then answer the attempt's name refusal so the relaunch tab is created after the manual tab; assert the walk adopts the relaunch tab, the manual tab stays open, and the walk still exhausts with the same account and notification. Add a person-close variant in the same file: open the role attempt and the manual same-harness tab, close the attempt tab as the person would, advance past the deciding tick, then make the manual tab ready and feed it a limit screen, asserting the walk opens nothing further, posts nothing, and leaves the manual tab. Add an ambiguous variant: a manual same-harness remote tab carrying the entry model opened after the attempt, then the attempt's name refusal, asserting the walk adopts neither candidate and opens or posts nothing further. Build with `$janissary/scripts/run.mjs check-diff` and confirm the extended and new cases fail against the current first-match search because the manual tab is adopted, not for setup reasons.
2. In `src/harness/role-tab-attempt.ts`, add the pure candidate-selection helper over the tab list, attempt label, known-labels baseline, current entry, and remote address, returning the unique tab that is absent from the baseline, is a harness tab with the entry harness name, carries the entry model, and records the remote address, or `undefined` when zero or more than one tab qualifies. In `tickWalk` in `src/harness/role-tab-walk.ts`, replace the `.find` search with a call to that helper, and add beside the adopted branch the note that a same-model manual tab can still be adopted when it is the unique candidate. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness.md` in the Name clashes section's remote-launch paragraphs with a concise factual addition: a remote role walk whose attempt tab vanishes before ready re-acquires a replacement tab only when exactly one tab opened since the attempt uniquely matches the attempt's harness, model, and remote address, and otherwise ends silently as today's exit ending. Build with `$janissary/scripts/run.mjs check-diff`. No `help/` page describes this replacement behavior, so no help page changes in this fix.

## UI design

1. No surface, control, or key binding is added or changed. The person-visible change is in tab lifecycle only: in the refusal and person-close cases above, a manually opened same-harness tab is no longer focused, prompted, or closed as the walk's attempt, and the creator tab's transcript and notifications are unchanged except that a walk which would have exhausted through the wrong tab no longer posts that account.

## Tests

- `src/harness/manager.test.ts`, `walks remote attempts resolved locally, re-acquires after a name refusal, and advances once on a limit`, extended with a manual same-harness remote tab with an absent model opened after the attempt and before the refusal: the walk adopts the relaunch tab instead, the manual tab remains, and exhaustion posts the same account and launch-refused notification (Requirements 1, 2 and 5; Preserved behavior 1).
- `src/harness/manager.test.ts`, new person-close variant: only the manual same-harness tab is new when the attempt tab is closed, and the walk opens and posts nothing even after the manual tab becomes ready and shows a limit (Requirements 3 and 4; Preserved behavior 2).
- `src/harness/manager.test.ts`, new ambiguous variant: a manual tab carrying the entry model on the walk's remote address plus the genuine relaunch leave the walk adopting neither, opening nothing further and posting nothing (Requirement 4).
- Existing tests that must keep passing unchanged through the diff check: `settles silently when the attempt tab is left in exited status, watching it no further` and `ends silently on an unexplained exit before commit, opening and posting nothing` in `src/harness/manager.test.ts` (Preserved behavior 3 and 4).

## Out of scope

- Naming the relaunched tab from the manager's relaunch path, or otherwise identifying the relaunch tab directly; the unique same-model, same-remote manual tab residue stays documented beside the adopted branch.
- Any change to local (non-remote) attempt endings, the walker's outcome handling, or the exhaustion account format.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; user and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan, and the resolved entry asks for no documentation change, so no documentation-backlog refile is needed.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development) after each implementation step. Manual check: in a scratch instance, run a remote role walk whose first label is refused on the far host while a manual same-harness tab with another or no model is open on the same host, and confirm the walk adopts the relaunched tab, prompts it only after ready, and exhausts with the usual account; repeat with the attempt tab closed by hand and only the manual tab new, and confirm nothing opens, nothing is posted, and the manual tab stays open — a visible failure is the manual tab receiving a prompt, being closed as an advance, or the creator tab gaining an exhaustion account in the person-close case.
