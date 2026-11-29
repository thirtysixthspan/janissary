# Share untrusted-content framing for monitor and launcher prompts
**Complexity: 3/10** — About 72 added lines across three existing production files and four behavior requirements (p=4.80).

## Goal

Give the monitor and launcher summarizer one implementation for session-specific delimiter generation, the shared trust instruction, and wrapping text between the named marker. Keep each caller's prompt and reply format stable.

## Requirements

1. Expose the framing factory through the server plugin contract “as an additive surface” under API v3.
2. Preserve “each caller's current wording” of the monitor's priming instruction.
3. Preserve “each caller's current wording” of the launcher's priming instruction.
4. Keep “the launcher's `[[tab:<label>]]` marker and `REPLY_FORMAT` untouched.”

## Design decisions

- Put the factory in a server-side leaf shared by the monitor and plugin API. It creates a fresh UUID on each request, builds the common instruction lines, and wraps already-rendered content verbatim.
- Give each caller its own marker prefix and wording for the opening marker sentence, source, claim qualifier, and instruction priority. The shared factory supplies the exact lines common to both.
- Publish the factory as an additive function export. Neither consumer adds a capability request, and existing plugins can keep their current imports.

## Preserved behavior

1. The monitor generates a fresh delimiter for each request, avoiding reuse across sessions. Covered by “generates a unique token each call” in `src/monitor/framing.test.ts`.
2. The monitor entry keeps the target label outside the framed body. Covered by “keeps the tab label heading outside the delimited block” in `src/monitor/framing.test.ts`.
3. The launcher regenerates its delimiter and primes again if the ACP session changes, without carrying the old session's marker forward. Covered by “re-primes, with a fresh delimiter, when the session it primed was replaced” in `src/plugins/launcher/summarizer.test.ts`.
4. The launcher uses the same routing marker to request and read tab summaries, with no extra blocks required in replies. Covered by “names the marker shape the parser reads, and asks for nothing else” in `src/plugins/launcher/summarizer.test.ts`.

## Assumptions

1. The framing configuration is caller-owned static text. `src/monitor/framing.ts:34` defines `TRUST_FRAMING_INSTRUCTIONS` and `src/plugins/launcher/summarizer.ts:27` defines `trustFraming` as fixed templates.
2. The server plugin API can add a function without changing declarations. `src/plugins/api.ts:461` already publishes `createShellMarkerNonce` on those terms.

## Existing functionality

1. `src/monitor/framing.ts:12` defines `generateSessionDelimiter` with a distinct monitor prefix.
2. `src/plugins/launcher/summarizer.ts:43` defines `generateDelimiter` with a distinct launcher prefix.
3. `src/plugins/launcher/summarizer.ts:134` uses `primingText` to combine the persona body, reply format, and the marker instruction.

## Implementation steps

1. Add `src/shared/untrusted-framing.ts` with the factory, and re-export it from `src/plugins/api.ts`. Extract the host-state types and guard from the API into `src/plugins/api-host-state.ts` to keep the API within its line limit. Keep the current export paths. Replace the duplicated generation, instruction layout, and marker wrapping in `src/monitor/framing.ts` and `src/plugins/launcher/summarizer.ts`. Preserve the monitor entry's whitespace handling and each caller's trusted heading. The factory's contract comment specifies that instruction wording comes from trusted callers and framed data remains verbatim. Run `$janissary/scripts/run.mjs check-diff`.
2. Add a contract test for the public factory in `src/shared/untrusted-framing.test.ts` and add exact priming-text expectations to the existing monitor and launcher tests. Run `$janissary/scripts/run.mjs check-diff`.
3. Record the additive server API export in `product/specs/tab-plugins.md` and remove the resolved entry from the technical-debt backlog. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The monitor and launcher continue displaying reports and summaries in their existing surfaces.

## Tests

1. Import the factory from the server plugin API. Verify its API version, prefix and UUID shape, and unchanged multiline payload between matching markers (requirement 1).
2. Assert the exact monitor trust paragraph for a fixed marker in `src/monitor/framing.test.ts` (requirement 2).
3. Assert the exact launcher priming prompt for a fixed persona body and marker in `src/plugins/launcher/summarizer.test.ts` (requirements 3–4).

## Out of scope

Changes to ACP permissions, routing labels, session restarts, or either persona's wording.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Review the fixed-marker expectations in both prompt tests and run the compiled plug-in API and the two prompt builders with a short sample line. The marker named in each priming paragraph must match both lines bounding its sample content, and the launcher prompt must still request one `[[tab:<label>]]` reply block per tab.
