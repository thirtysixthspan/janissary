<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Treat a provider clip that measures zero seconds as an invalid response, closing a functionality gap in the core run's audio validation.

Existing Issue: runTts accepts any clip whose duration audioDurationSeconds returns as a number, and wavDurationSeconds returns 0 for a header-only WAV whose data chunk is empty or marked streamed with nothing after it, so a provider that returns no samples stops the auto walk and writes an empty clip reported as Wrote <path> (0.00 s). Severity: 3/10

Existing Risk: 3/10 - A provider that answers with a well-formed but silent body is recorded as a success, so auto never falls back to the next provider and the user plays or ships a clip with no audio.

Proposal Risk: 1/10 - A zero-second clip becomes invalid response and the walk moves on, so the remaining hazard is near-zero clips of a few samples, which the fallback still accepts and only a listening check would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "treat a zero-second tts clip as invalid response". In src/tts/run.ts, in the synthesize function's validation step, accept the bytes only when the duration from audioDurationSeconds in src/tts/duration.ts is defined and greater than zero, and otherwise push the invalid response failure exactly as an undefined duration does today, so the auto walk falls back and nothing is written. Leave src/tts/wav.ts and src/tts/mp3.ts unchanged, since their tests pin the reader contract and the zero-length reading is correct as a measurement. Add a case to src/tts/run.test.ts that returns a header-only WAV (buildWav from src/tts/audio.test.fixture.ts with a zero data length) from the first provider and a normal clip from the second, asserting the second provider's Wrote line, and one with that clip from a single provider asserting TTS failed (<id>): invalid response with no .janissary directory created. The existing provider-walk and invalid-bytes tests in src/tts/run.test.ts cover the behavior that must not move.
