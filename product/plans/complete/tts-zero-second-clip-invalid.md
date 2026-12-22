# Treat a zero-second tts clip as an invalid response

**Complexity: 1/10** — ~1 changed line in 1 production file, 3 requirements, 2 test scenarios (p=3.41)

## Goal

`runTts` accepts a provider's bytes whenever `audioDurationSeconds` returns a number. The WAV reader returns `0` for a header-valid WAV whose `data` chunk is empty, or is marked streamed with nothing after it. So a provider that answers with no samples ends the `auto` walk and writes an empty clip, reported as `Wrote <path> (0.00 s).`. This fix counts a clip that measures zero seconds as `invalid response`, the same as bytes the reader rejects. Under `auto` the walk then falls back to the next provider, and nothing is written when no provider answers with audio. The readers stay unchanged, because zero seconds is a correct measurement of an empty clip. Only the core run decides that such a clip is not a usable answer.

## Requirements

1. A provider clip that measures zero seconds fails that attempt with the reason `invalid response`. (Backlog entry: "Treat a provider clip that measures zero seconds as an invalid response".)
2. Under `auto`, after a zero-second clip from one provider, the run falls back to the next eligible provider and prints only that provider's `Wrote <path> (<seconds> s).` line. (Backlog proposal: "the auto walk falls back"; source requirement 11: "Under `auto`, when a provider fails the command falls back to the next eligible configured provider and prints only the eventual result".)
3. When the only provider returns a zero-second clip, the run prints `TTS failed (<id>): invalid response.` and writes nothing, so no `.janissary` directory is created. (Backlog proposal: "asserting TTS failed (<id>): invalid response with no .janissary directory created"; source requirement 28: "a successful response that is not a well-formed file of the requested format prints `invalid response`".)

## Design decisions

- Make the change in `synthesize` in `src/tts/run.ts`. Accept the bytes only when the measured duration is defined and greater than zero. Otherwise push the existing `invalid response` failure. This keeps one failure path for unreadable and empty clips (see [Assumption 1](#assumptions)).
- Leave `src/tts/wav.ts`, `src/tts/mp3.ts`, and `src/tts/duration.ts` unchanged. Subplan 2 deliberately measures a zero-length `data` chunk as `0`, and `src/tts/wav.test.ts` pins that measurement (see [Assumption 2](#assumptions)). The MP3 reader cannot return zero, because it returns no duration unless it finds at least one frame (see [Assumption 3](#assumptions)). The guard still covers both formats.
- Build the empty clip in the tests with `buildWav({ dataLength: 0 })` from `src/tts/audio.test.fixture.ts`.
- `product/specs/tts.md` does not exist yet. Subplan 13 creates it and lists the reasons. Add to that subplan's `invalid response` reason that it also covers a clip that measures zero seconds, so the spec it writes records this behavior (see [Assumption 4](#assumptions)).

## Preserved behavior

1. Bytes that are not the requested format still fail with `invalid response` and write nothing. A regression would accept bytes the reader rejects. Pinned by `runTts provider walk` "fails bytes that are not the requested format with invalid response and writes nothing" in `src/tts/run.test.ts`.
2. After invalid bytes, `auto` still falls back to the next provider. A regression would stop the walk at the first invalid answer. Pinned by "falls back to the next provider after invalid bytes".
3. A normal one-second WAV is still written and reported as `(1.00 s)`. A regression would reject a valid clip. Pinned by `runTts success` "writes the default file named from now and answers the Wrote line".
4. The WAV reader still measures a zero-length `data` chunk as `0`. A regression would change the reader contract. Pinned by "gives zero for a zero-length data chunk" in `src/tts/wav.test.ts`.

## Assumptions

1. `synthesize` currently accepts any defined duration: `src/tts/run.ts:88` "if (duration !== undefined) return { bytes: outcome.bytes, duration };", followed by `src/tts/run.ts:89` "failures.push({ name: manifest.id, reason: 'invalid response' });".
2. The WAV reader measures data to the end for a declared size of `0` or streamed: `src/tts/wav.ts:28` "(size === 0 || size === STREAMED_SIZE)". `src/tts/wav.test.ts:45` "expect(wavDurationSeconds(buildWav({ dataLength: 0 }))).toBe(0);".
3. The MP3 reader returns no duration when it finds no first frame: `src/tts/mp3.ts:78` "if (first === undefined) return;". Otherwise it returns `src/tts/mp3.ts:87` "(frames * first.samplesPerFrame) / first.sampleRate" with at least one frame.
4. Subplan 13 lists the failure reasons for the help page and the spec: `product/plans/ready/tts-command-elevenlabs-13-typed-command-and-help.md:40` "the reasons (`timed out after 300 s`, `invalid response`,".

## Existing functionality

1. The `invalid response` failure push in `synthesize`, `src/tts/run.ts:89`, reused for the zero-second case.
2. `buildWav` in `src/tts/audio.test.fixture.ts:53` "export function buildWav(options: WavOptions = {}): Uint8Array {", with its `dataLength` option.
3. The `fakeProvider` and `deps` test helpers in `src/tts/run.test.ts:50` "function fakeProvider(" and `src/tts/run.test.ts:69` "function deps(".

## Implementation steps

1. In `synthesize` in `src/tts/run.ts`, change the accept condition so the bytes are returned only when the duration is defined and greater than zero. Everything else falls through to the existing `invalid response` push. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below to the `runTts provider walk` block of `src/tts/run.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `product/plans/ready/tts-command-elevenlabs-13-typed-command-and-help.md`, extend the `invalid response` reason in the Errors list to say it also covers a clip that measures zero seconds. Build: `$janissary/scripts/run.mjs check-diff`.

Example, with a provider that answers with a WAV header and no samples:

```
tts text Hi --provider elevenlabs
TTS failed (elevenlabs): invalid response.
```

## Tests

- `src/tts/run.test.ts`: "falls back to the next provider after a zero-second clip". The first provider returns `buildWav({ dataLength: 0 })` and the second returns the normal clip. The test asserts the outcome text is `Wrote <default file> (1.00 s).` and that the second provider was called once (requirements 1, 2).
- `src/tts/run.test.ts`: "fails a zero-second clip from the only provider with invalid response and writes nothing". The only provider, `elevenlabs`, returns `buildWav({ dataLength: 0 })`. The test asserts `{ kind: 'failure', text: 'TTS failed (elevenlabs): invalid response.' }` and that `root/.janissary` does not exist (requirements 1, 3).

## Out of scope

- Near-zero clips of a few samples, which still count as a success. Only a listening check would catch them.
- Any change to the WAV or MP3 duration readers or their tests.
- Writing `product/specs/tts.md`, which subplan 13 creates.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It must pass with the two new tests and with every existing `src/tts/run.test.ts` and `src/tts/wav.test.ts` case unchanged. No caller registers `tts` yet, so there is no command to type in a running app. The new `runTts` tests are the end-to-end check at the core. Confirm by reading `src/tts/run.ts` that the only change is the accept condition in `synthesize`.
