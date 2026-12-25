# Pin demo-video caption punctuation, fractional rounding and minute/hour timestamps

**Complexity: 2/10** — 0 added production lines in 0 production files, 6 requirements and 6 scenarios (p=3.67)

## Goal

No caption case in `scripts/demo-video/captions.test.mjs` discriminates the sentence and timestamp boundaries `buildCaptions` already promises in `scripts/demo-video/captions.mjs`: every non-decimal sentence boundary is punctuation followed by a space or the end of the text, every cue time is a whole number of milliseconds below four seconds chosen to divide evenly, and the proportional boundaries are exact. Splitting at every punctuation mark, truncating fractional timestamps, or always printing zero minutes would pass every existing case, so real narration with abbreviations such as `e.g.` would fragment, fractional cue boundaries would drift by truncation, and every timestamp after the first minute of a take would be misstated without any case failing. `splitSentences` already suppresses a split when the character after `.`, `!` or `?` is not whitespace, separately from the decimal-point digit exception, and `formatTimestamp` already rounds fractional milliseconds and computes minute and hour fields; this fix adds the missing cases that pin those promised boundaries, with no production change unless a case exposes a fault.

## Requirements

1. A period followed by a non-space character does not end a sentence, so `Hello.World` is one caption for the whole text. (Recorded entry: "No caption case splits at punctuation followed by a non-space", promising one caption for `Hello.World`)
2. An exclamation or question mark followed by a non-space character does not end a sentence, so `Stop!Go?Wait.` is one caption for the whole text. (Recorded entry: "splits at punctuation followed by a non-space", where punctuation covers `.`, `!` and `?`)
3. The internal periods of an abbreviation followed by a non-space character do not end a sentence, while the period after it followed by a space does, so `Use e.g. this.` is the two captions `Use e.g.` and `this.`. (Recorded entry: "an abbreviation such as `Use e.g. this.`", promised as `Use e.g.` then `this.`)
4. A fractional proportional cue boundary is rounded to the nearest millisecond, neither truncated nor rounded up unconditionally: a boundary at 666.666... ms prints 667 and a boundary at 1333.333... ms prints 1333. (Recorded entry: "rounds a fractional cue boundary", promising a boundary like 666.67 ms rounded to 667)
5. A cue at or past 60 seconds prints a non-zero minute field, so a cue starting at 60000 ms begins `00:01:00.000`. (Recorded entry: "reaches a minute or hour timestamp", promised for "a cue at or past 60 seconds")
6. A cue at or past one hour prints non-zero hour and minute fields, so a cue starting at 3661000 ms begins `01:01:01.000`. (Recorded entry: "reaches a minute or hour timestamp", promised as "minute and hour fields")

## Design decisions

- Make no production change in advance: `splitSentences` in `scripts/demo-video/captions.mjs` already continues past a punctuation mark whose next character is not whitespace, separately from the digit-dot-digit decimal exception, and `formatTimestamp` already rounds with `Math.round` and derives hours and minutes from the total, so each promised result already follows from the code; the missing piece is discrimination, and a new case failing against this code would be fixed in place before the plan is completed rather than silently expanding scope.
- Add six cases to the existing `buildCaptions` describe in `scripts/demo-video/captions.test.mjs`, beside the decimal case that already pins the digit exception there. Each asserts the exact whole WebVTT output with hand-worked cue times, so a wrong split, a truncated or ceilinged boundary, or a zeroed minute or hour field changes the expected text.
- The fractional case uses three equal-length sentences in a 2000 ms clip, giving boundaries at 2000/3 and 4000/3 ms: truncating prints 666 and 1333, rounding up prints 667 and 1334, and only rounding to nearest prints 667 and 1333, so the one case discriminates both wrong directions at once.
- The minute case starts a one-sentence cue at exactly 60000 ms and the hour case at 3661000 ms, so the minute case pins the minute field turning non-zero at the boundary while the hour case pins both the hour and minute fields non-zero together; always printing zero hours or zero minutes fails the hour case, and always printing zero minutes fails both.
- State the newly pinned boundaries in the Assembling a take section of `product/specs/demo-videos.md`, in the captions paragraph beside the existing sentence-end promise: punctuation followed by a non-space character, including the internal periods of an abbreviation, does not end a sentence, fractional cue times are rounded to the nearest millisecond, and cue timestamps carry minute and hour fields past the first minute and hour. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A decimal point between two digits still does not end a sentence, while the period after the number followed by a space does; the representative existing test is 'does not split a sentence at a decimal point between digits' in `scripts/demo-video/captions.test.mjs`, and it guards against the new non-space cases widening the suppression to a period followed by a space.
2. A clip's span is still shared among its sentences in proportion to their lengths with contiguous exact boundaries when they divide evenly; the representative existing test is 'makes one caption per sentence, sharing the clip span by sentence length' in `scripts/demo-video/captions.test.mjs`, and it guards against the new fractional case changing the proportional sharing itself rather than only its rounding.
3. Punctuation followed by a space or the end of the text still ends a sentence, including after `!` and `?`, and cue text still has its whitespace collapsed; the representative existing test is 'splits after exclamation and question marks as well as periods' in `scripts/demo-video/captions.test.mjs`, and it guards against the new non-space cases suppressing the ordinary spaced splits.

## Assumptions

1. `scripts/demo-video/captions.mjs:5` settles that `splitSentences` owns the sentence boundaries, in `"function splitSentences(text) {"`.
2. `scripts/demo-video/captions.mjs:12` settles the decimal-point digit exception as a separate guard before the non-space guard, in `"if (char === '.' && /\d/.test(text[index - 1] ?? '') && /\d/.test(next ?? '')) continue;"`.
3. `scripts/demo-video/captions.mjs:13` settles that a punctuation mark followed by a non-space, non-end character does not end a sentence, in `"if (next !== undefined && !/\s/.test(next)) continue;"`.
4. `scripts/demo-video/captions.mjs:26` settles that timestamps round fractional milliseconds to the nearest millisecond, in `"const total = Math.max(0, Math.round(milliseconds));"`.
5. `scripts/demo-video/captions.mjs:27` settles the hour field, in `"const hours = Math.floor(total / 3_600_000);"`, and `:28` settles the minute field, in `"const minutes = Math.floor((total % 3_600_000) / 60_000);"`.
6. `scripts/demo-video/captions.mjs:47` settles the proportional fractional cue start, in `"const cueStart = index === 0 ? startMs : startMs + (durationMs * cumulative) / totalLength;"`, and `:49` settles the proportional fractional cue end, in `"const cueEnd = startMs + (index === sentences.length - 1 ? durationMs : (durationMs * cumulative) / totalLength);"`.
7. `product/specs/demo-videos.md:61` settles the existing sentence-end promise the new cases pin, in `"A sentence ends after `.`, `!` or `?` followed by whitespace or the end of the text, except that a `.` between two digits does not end one;"`.

## Existing functionality

1. `scripts/demo-video/captions.mjs:5` `splitSentences` already suppresses splits at punctuation followed by a non-space and at a digit-dot-digit decimal; the new cases pin its suppression separately from the decimal test at `scripts/demo-video/captions.test.mjs:57`, which covers only the digit exception.
2. `scripts/demo-video/captions.mjs:25` `formatTimestamp` already rounds and computes hours, minutes and seconds; the new cases pin its rounding and its minute and hour fields where every existing cue time is whole and below four seconds.
3. `scripts/demo-video/captions.mjs:35` `buildCaptions` is the pure entry the new cases call directly, returning the whole WebVTT text for exact assertion with no new helper.
4. `scripts/demo-video/captions.test.mjs:5` the existing `buildCaptions` cases already assert exact WebVTT strings in the same style, including hand-worked proportional boundaries at `:9` and `:21`.

## Implementation steps

1. In `scripts/demo-video/captions.test.mjs`, add the three punctuation cases named in the Tests section: `Hello.World` as one caption, `Stop!Go?Wait.` as one caption, and `Use e.g. this.` as `Use e.g.` then `this.` in a 1300 ms clip. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/captions.test.mjs`, add the fractional-rounding case with three equal sentences in a 2000 ms clip and the minute and hour timestamp cases starting at 60000 ms and 3661000 ms. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add the newly pinned boundaries to the Assembling a take section's captions paragraph: punctuation followed by a non-space character does not end a sentence, fractional cue times round to the nearest millisecond, and cue timestamps carry minute and hour fields. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/captions.test.mjs`: 'does not split a sentence at a period followed by a non-space' — `Hello.World` in a 2000 ms clip is the single caption `Hello.World` from `00:00:00.000` to `00:00:02.000` (requirement 1). Splitting at every period fragments it into `Hello.` and `World` captions.
- `scripts/demo-video/captions.test.mjs`: 'does not split a sentence at exclamation or question marks followed by a non-space' — `Stop!Go?Wait.` in a 2200 ms clip is the single caption `Stop!Go?Wait.` from `00:00:00.000` to `00:00:02.200` (requirement 2). Splitting at every `!` and `?` fragments it into `Stop!`, `Go?` and `Wait.`.
- `scripts/demo-video/captions.test.mjs`: 'splits after an abbreviation at the period followed by a space, not its internal periods' — `Use e.g. this.` in a 1300 ms clip is `Use e.g.` from `00:00:00.000` to `00:00:00.800` and `this.` from `00:00:00.800` to `00:00:01.300`, the 8:5 length split of 1300 ms (requirement 3). Splitting at every period gives `Use e.`, `g.` and `this.` instead.
- `scripts/demo-video/captions.test.mjs`: 'rounds fractional cue boundaries to the nearest millisecond' — `Aa. Bb. Cc.` in a 2000 ms clip has boundaries at 666.666... ms and 1333.333... ms printing `00:00:00.667` and `00:00:01.333`, ending `00:00:02.000` (requirement 4). Truncating prints `00:00:00.666` for the first boundary and rounding up prints `00:00:01.334` for the second.
- `scripts/demo-video/captions.test.mjs`: 'prints the minute field for a cue at sixty seconds' — `Hello.` starting at 60000 ms with a 2000 ms duration is `00:01:00.000 --> 00:01:02.000` (requirement 5). Always printing zero minutes prints `00:00:00.000` and `00:00:02.000` instead.
- `scripts/demo-video/captions.test.mjs`: 'prints the hour and minute fields for a cue past an hour' — `Hello.` starting at 3661000 ms with a 1000 ms duration is `01:01:01.000 --> 01:01:02.000` (requirement 6). Always printing zero hours prints `00:01:01.000` instead, and always printing zero minutes prints `01:00:01.000` instead.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Any production change beyond a fault a new case exposes: `splitSentences` and `formatTimestamp` already state the promised boundaries.
- Caption behavior already pinned — spaced and end-of-text splits, the decimal exception, multi-line whitespace collapsing, proportional sharing of evenly dividing spans, and the gap between clips — except as preserved behavior.
- Help pages and the user and developer documentation trees: no help page describes `demo-video` captions, and neither tree is edited by this fix.
- The resolved entry's removal from `product/backlog/pull-request.md` is bookkeeping in the publishing task step, not part of this plan's code change.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development).
2. Mutation checks, each restored afterwards with the check green again and `scripts/demo-video/captions.mjs` byte-identical to the starting head unless a new case exposed a fault that was fixed in place: deleting the non-space guard at `captions.mjs:13` fails exactly the three punctuation cases (`Hello.World`, `Stop!Go?Wait.` and `Use e.g. this.`) by fragmenting them at every punctuation mark; replacing `Math.round` with truncation in `formatTimestamp` fails exactly the fractional case at its first boundary by printing 666; replacing it with rounding up fails exactly the fractional case at its second boundary by printing 1334; forcing the minute field to zero fails exactly the minute and hour cases; and forcing the hour field to zero fails exactly the hour case. The change is incomplete if any mutation passes its case, a caption fragments at a non-space punctuation mark, a fractional boundary truncates, or a timestamp at or past a minute or an hour prints zero in its minute or hour field.
