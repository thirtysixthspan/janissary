# Add dependency-free WAV and MP3 duration readers

**Complexity: 5/10** — 38 test scenarios, 9 requirements, ~160 added lines in 3 new files, 0 edited files (p=5.71)

## Goal

The `tts` command prints the written clip's duration, which the later narrated-video build times against, and it must reject a provider response that is not a well-formed file of the requested format. No installed dependency parses audio. This subplan adds exact, dependency-free duration readers for WAV and MP3 and one dispatcher over them; a reader that rejects the bytes is how the core will detect an `invalid response`.

This is subplan 2 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-1-token-and-provider-contract.md` for `TtsFormat` in `src/tts/format.ts`, and on nothing else. `tts-command-elevenlabs-9-core-run.md` is its only consumer.

## Requirements

1. The duration of a WAV file is its `data` chunk length divided by the `fmt ` chunk's byte rate. (Source requirement 23: "The duration of a WAV file is its `data` chunk length divided by the `fmt ` chunk's byte rate.")
2. RIFF chunks are walked in any order: a `fmt ` chunk after the `data` chunk is found, unknown chunks such as `LIST` are skipped, and the one pad byte after an odd-sized chunk is honored. (Source design decision: "the WAV rule walks RIFF chunks in any order".)
3. When the declared `data` size is `0` or `0xFFFFFFFF`, the bytes actually present after the `data` chunk header are used as its length. (Source design decision: "uses the bytes present when the declared data size is 0 or `0xFFFFFFFF`".)
4. WAV bytes that are not well-formed are rejected and the reader returns no duration: bytes not starting with `RIFF` and `WAVE`, no `fmt ` chunk, no `data` chunk, a `fmt ` chunk shorter than 16 bytes, a byte rate of zero, or a chunk whose declared size runs past the end of the bytes (other than a `data` chunk declaring `0` or `0xFFFFFFFF`). (Source requirement 28, the basis of `invalid response`: "a successful response that is not a well-formed file of the requested format prints `invalid response`".)
5. The duration of an MP3 file is the number of MPEG audio frames times the samples per frame, divided by the sample rate: 1152 samples per frame for MPEG-1 Layer III and 576 for MPEG-2 and MPEG-2.5 Layer III. Frames are walked header to header using the sync word, version, layer, bitrate index, sample-rate index, and padding bit. (Source requirement 23; source design decision on MP3.)
6. A leading ID3v2 tag is skipped before the first frame, including its ten-byte footer when the tag declares one. (Source requirement 23: "after skipping a leading ID3v2 tag".)
7. MP3 bytes with no valid frame header exactly where the first frame must start (offset 0, or right after the ID3v2 tag) are rejected and the reader returns no duration. A header is not valid when the sync bits are missing, the version is reserved, the layer is not III, the bitrate index is free-format (`0`) or reserved (`15`), or the sample-rate index is reserved (`3`). A malformed ID3v2 tag (a size byte with its high bit set, or a tag running past the end of the bytes) is also rejected. (Source requirement 28.)
8. The MP3 duration counts encoder padding frames, such as a LAME/Info frame, so it may exceed the audible length by up to about 50 ms. This is accepted and recorded in the `src/tts/mp3.ts` module comment, together with the upgrade path of reading the LAME/Info header's delay and padding fields. (Source requirement 58: "The MP3 duration counts encoder padding frames … This is accepted; the upgrade path is reading the LAME/Info header's delay and padding fields.")
9. One dispatcher, `audioDurationSeconds(format, bytes)`, returns the WAV reader's result for `wav` and the MP3 reader's result for `mp3`, and returns no duration when that reader rejects the bytes. (Source implementation step 1: "`src/tts/duration.ts` (`audioDurationSeconds(format, bytes)` choosing between them); each returns nothing for bytes it rejects".)

## Design decisions

- `src/tts/wav.ts` exports `wavDurationSeconds(bytes)`, `src/tts/mp3.ts` exports `mp3DurationSeconds(bytes)`, and `src/tts/duration.ts` exports `audioDurationSeconds(format, bytes)`, importing `TtsFormat` from `./format.js` and the two readers from `./wav.js` and `./mp3.js`. Each takes a `Uint8Array` and returns a number of seconds or `undefined` for rejected bytes; none throws. The dispatcher switches over `TtsFormat` so a third format added later fails typecheck until it is handled. See [Assumption 1](#assumptions).
- Each reader builds its `DataView` from the array's own window, the `buffer` together with `byteOffset` and `byteLength`, never from `bytes.buffer` alone: the bytes the core passes may be a view into a larger pooled buffer (a Node `Buffer` or a `subarray`), and a view over the whole buffer would read the wrong bytes. A test passes a subarray with a nonzero offset to pin this.
- Every read is bounds-checked against `byteLength` before it is made, so truncated input returns `undefined` instead of the `RangeError` a `DataView` throws.
- Four-character codes (`RIFF`, `WAVE`, `fmt `, `data`, `ID3`) are compared byte by byte or decoded with `String.fromCodePoint`; `String.fromCharCode` is not used, because `unicorn/prefer-code-point` rejects it. See [Assumption 3](#assumptions).
- WAV: the 12-byte RIFF header is `RIFF`, a little-endian size, then `WAVE`. The RIFF size field is ignored, because a streamed WAV may carry a placeholder there; the walk runs to the end of the bytes. Each chunk has a four-byte id and a little-endian 32-bit size; the walk advances by eight plus the size, plus one more when the size is odd. The byte rate is the little-endian 32-bit field at offset 8 of the `fmt ` chunk body, after the audio format, channel count, and sample rate. The first `fmt ` and the first `data` chunk win; later duplicates are skipped like unknown chunks. Fewer than eight bytes left at the end (for example a missing final pad byte) ends the walk without rejecting.
- WAV `data` with a declared size of `0` or `0xFFFFFFFF` runs to the end of the bytes, so the walk stops there; a `fmt ` chunk must come before such a `data` chunk to be found. A `data` chunk with a real declared size that is larger than the bytes present is truncated and rejected (requirement 4). A zero-length `data` chunk with a valid `fmt ` chunk is a valid WAV of duration `0`, not a rejection.
- MP3 ID3v2 skip: when the bytes start with `ID3` and at least ten bytes are present, the tag occupies ten header bytes plus the 28-bit syncsafe size in bytes 6 to 9 (seven low bits of each byte, most significant first), plus ten footer bytes when bit 4 (`0x10`) of the flags byte (byte 5) is set. Only one leading tag is skipped, and the first frame must start exactly at the following offset; the reader does not scan forward for a sync word.
- MP3 frame header: the four header bytes are read as one big-endian 32-bit value. The top 11 bits must all be set. Version bits `11` are MPEG-1, `10` MPEG-2, `00` MPEG-2.5, and `01` is reserved. Layer bits `01` are Layer III; any other value ends the walk. The protection, private, channel-mode, and later bits are ignored, because they do not change the frame length. Bit extraction uses unsigned shift and mask, which the lint config allows (there is no `no-bitwise` rule), and the integer part of the frame length uses `Math.trunc`, never `| 0`, which `unicorn/prefer-math-trunc` rejects. See [Assumption 3](#assumptions).
- MP3 tables, in kilobits per second for bitrate indexes 1 to 14: MPEG-1 Layer III is 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320; MPEG-2 and MPEG-2.5 Layer III are 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160. Sample rates for indexes 0 to 2 are 44100, 48000, 32000 Hz for MPEG-1; 22050, 24000, 16000 Hz for MPEG-2; and 11025, 12000, 8000 Hz for MPEG-2.5.
- MP3 frame length in bytes is the integer part of 144 × bitrate ÷ sample rate for MPEG-1, or 72 × bitrate ÷ sample rate for MPEG-2 and 2.5, with the bitrate in bits per second (the table value × 1000), plus one when the padding bit is set. For example 128 kbps at 44.1 kHz gives 417 bytes, or 418 padded.
- MP3 frame walk: the first frame fixes the version, layer, and sample-rate index, and so the samples per frame and the sample rate used in the duration. The walk counts a frame for each valid header and advances by its frame length. It stops at the first position with fewer than four bytes left, a header that is not valid, or a header whose version or sample-rate index differs from the first frame's, so trailing bytes such as an ID3v1 `TAG` block end the walk instead of being counted. A final frame whose header is valid but whose body is cut off by the end of the bytes is still counted. The duration is the frame count × samples per frame ÷ sample rate.
- No dependency is added; both formats get exact durations. The 44.1 kHz WAV formats ElevenLabs gates to its Pro tier are not needed, because the provider asks for 24 kHz WAV. (Source design decision.)
- Numeric literals follow `unicorn/numeric-separators-style`: decimal literals of five or more digits are grouped by thousands (`44_100`, `144_000`) and hex literals in pairs (`0xFF_FF_FF_FF`). See [Assumption 3](#assumptions).
- The test byte builders live in one test fixture, `src/tts/audio.test.fixture.ts`, imported by the three test files as `./audio.test.fixture.js`, following the `.test.fixture.ts` convention so it is neither compiled into `dist/` nor collected as a test file; `tts-command-elevenlabs-9-core-run.md` can reuse it for its synthetic WAV and MP3 bytes. It exports a WAV builder taking the byte rate, the data length, the declared data size, the chunk order, and extra chunks, and an MP3 builder taking the frame count, the version, the bitrate, the sample rate, the padding bit, and an optional ID3v2 tag with or without a footer. See [Existing functionality 1](#existing-functionality).
- Every new source file stays under the 200-line `max-lines` limit without extraction: `src/tts/mp3.ts`, the largest, is about 90 code lines including the two tables. See [Assumption 2](#assumptions).

## Preserved behavior

None found. This subplan adds new modules and changes no existing behavior.

## Assumptions

1. `TtsFormat` is `'wav' | 'mp3'` in `src/tts/format.ts`, delivered by the earlier subplan: its Design decisions put `TtsFormat` in a new `src/tts/format.ts`, derived from the `TTS_FORMATS` tuple (`tts-command-elevenlabs-1-token-and-provider-contract.md`).
2. ESLint `max-lines` caps a source file at 200 lines excluding blanks and comments, and test files are exempt: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`, `eslint.config.mjs:116` `files: ['**/*.test.ts', '**/*.test.tsx', '**/*.test-d.ts'],` with `rules: { 'max-lines': 'off' }`. A `.test.fixture.ts` file is not in that exemption.
3. The config enables every `unicorn` recommended rule and has no `no-bitwise` rule, so `unicorn/prefer-math-trunc`, `unicorn/prefer-code-point`, `unicorn/no-useless-undefined`, and `unicorn/numeric-separators-style` apply, while `unicorn/number-literal-case` is turned off by Prettier: `eslint.config.mjs:17` `unicorn.configs['flat/recommended'],`, `node_modules/eslint-plugin-unicorn/rules/numeric-separators-style.js:61` `hexadecimal: {minimumDigits: 0, groupLength: 2},`, `node_modules/eslint-config-prettier/index.js:254` `"unicorn/number-literal-case": "off",`. Because of `unicorn/no-useless-undefined`, a rejecting path is a bare `return;`, not `return undefined;`.
4. A `.test.fixture.ts` file is excluded from the production build and from the type-aware lint block, and is not collected as a test: `tsconfig.json:15` `"exclude": ["src/**/*.test.*", "src/**/*.test-d.ts"]`, `eslint.config.mjs:75` `ignores: ['**/*.test.ts', '**/*.test.tsx', '**/*.test-d.ts', '**/*.test.fixture.ts'],`, `vitest.config.ts:14` `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],`.

## Existing functionality

1. The `.test.fixture.ts` convention for helpers shared by several test files, the model for `src/tts/audio.test.fixture.ts`: `src/mcp/http.test.fixture.ts:1` `import type { McpHttpHandler } from '@modelcontextprotocol/server';`, imported as `./http.test.fixture.js` by `src/mcp/manager-http.test.ts`.

No module in the repository parses WAV or MP3 bytes; `src/plugins/audio/manifest.ts`, `src/serve-static.ts`, and `src/serve-web/content-type.ts` only map the extensions to MIME types.

## Implementation steps

1. **Readers.** Add `src/tts/wav.ts`, `src/tts/mp3.ts` (with the module comment recording requirement 8's accepted padding overcount and its upgrade path), `src/tts/duration.ts`, the shared builders in `src/tts/audio.test.fixture.ts`, and the colocated tests `src/tts/wav.test.ts`, `src/tts/mp3.test.ts`, and `src/tts/duration.test.ts`. No existing file changes, so nothing else can break. This step lands after `tts-command-elevenlabs-1-token-and-provider-contract.md`, because `src/tts/duration.ts` imports `TtsFormat`. Build: `$janissary/scripts/run.mjs check-diff`, which must pass on this commit alone.

Example results (from tests): a 24 kHz mono 16-bit WAV, byte rate 48,000, whose `data` chunk holds 48,000 bytes has a duration of `1` second; 100 MPEG-1 Layer III frames at 44.1 kHz have a duration of 100 × 1152 ÷ 44100 ≈ `2.612` seconds; 10 MPEG-2 Layer III frames at 22.05 kHz have 10 × 576 ÷ 22050 ≈ `0.261` seconds.

## Tests

- `src/tts/wav.test.ts`:
  - a 24 kHz mono 16-bit WAV gives `data` length ÷ byte rate (requirement 1);
  - the same bytes passed as a subarray of a larger buffer at a nonzero offset give the same duration (requirement 1);
  - `fmt ` after `data` is found; an extra `LIST` chunk is skipped, including an odd-sized one with its pad byte; a second `data` chunk does not change the duration (requirement 2);
  - declared data size `0` and `0xFFFFFFFF` each use the bytes present; a zero-length `data` chunk gives `0` (requirement 3);
  - non-RIFF bytes, a `RIFF` that is not `WAVE`, a missing `fmt `, a missing `data`, a 14-byte `fmt ` chunk, a zero byte rate, a real declared data size larger than the bytes present, and a header cut off mid-chunk each give `undefined` (requirement 4).
- `src/tts/mp3.test.ts`:
  - 100 MPEG-1 Layer III frames at 44.1 kHz give 100 × 1152 ÷ 44100; padded frames are one byte longer and each still counts 1152 samples (requirement 5);
  - 10 MPEG-2 Layer III frames at 22.05 kHz count 576 samples each (requirement 5);
  - a final frame whose body is cut off still counts; trailing `TAG` bytes after the last frame are not counted; a frame with a different sample-rate index ends the walk (requirement 5);
  - the same frames behind an ID3v2 tag, and behind an ID3v2 tag with the footer flag, give the same duration (requirement 6);
  - bytes with no frame sync, a Layer I header, a reserved version, a free-format bitrate, a reserved sample-rate index, an ID3v2 size byte with its high bit set, an ID3v2 tag running past the end, and junk between the tag and the first frame each give `undefined` (requirement 7);
  - a leading Info-style frame is counted as a frame (requirement 8).
- `src/tts/duration.test.ts`: `audioDurationSeconds('wav', …)` and `('mp3', …)` return the matching reader's duration; WAV bytes passed as `mp3` and MP3 bytes passed as `wav` give `undefined` (requirement 9).

## Out of scope

- Reading the LAME/Info header's delay and padding fields (requirement 8's upgrade path).
- Scanning for a sync word past junk, VBR (Xing/VBRI) frame-count headers, RF64 WAV, and formats other than WAV and MP3.
- Using the durations, mapping `undefined` to `invalid response`, and writing the file (`tts-command-elevenlabs-9-core-run.md`).

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/tts/mp3.ts` and confirm its module comment states the padding-frame overcount of up to about 50 ms and the LAME/Info delay-and-padding upgrade path; read `src/tts/wav.ts` and `src/tts/mp3.ts` and confirm each `DataView` is built with the array's `byteOffset` and `byteLength`. A missing note or a `DataView` over `bytes.buffer` alone is incomplete. There is no command to exercise yet; the end-to-end duration check is Verification 2 of `tts-command-elevenlabs-13-typed-command-and-help.md`, where a real ElevenLabs clip must print a plausible non-zero duration.
