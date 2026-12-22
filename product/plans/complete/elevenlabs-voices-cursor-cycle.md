# End the ElevenLabs voice-name page walk on any repeated cursor or a page cap

**Complexity: 2/10** — 5 requirements, ~8 added lines in 1 file, 3 test scenarios (p=4.14)

## Goal

`resolveVoiceId` turns `tts --voice-name` into a voice ID by following the ElevenLabs voices search's `next_page_token` while `has_more` is true. Today it stops only when the next cursor equals the one it just sent. A cursor sequence that returns to an older page, such as A, then B, then A, keeps requesting pages forever. Each request gets a fresh 300-second timeout, so a promptly answering but looping endpoint hangs the lookup until the user cancels, which contradicts the module comment's promise that a looping page cannot hang the attempt. This fix ends the walk on any cursor it has already sent and after a fixed number of pages, so a voice-name lookup always finishes.

This repairs the first entry of `product/backlog/pull-request.md` on PR #2674, recorded against `tts-command-elevenlabs-3-elevenlabs-voice-lookup.md`.

## Requirements

1. When a voices page has `has_more: true` and a `next_page_token` that the walk has already sent on any earlier request, not only the one just sent, the walk ends and matches the voices collected so far without another request. (Backlog entry: "end the voice-name page walk on any repeated cursor, not only an immediate repeat".)
2. A cursor sequence A, B, A ends after exactly three requests. (Backlog entry: "serves pages with cursors A, B, then A again and asserts the walk resolves after three `fetch` calls".)
3. One lookup fetches at most 50 pages. Reaching that cap ends the walk and matches the voices collected so far, the same way a missing cursor does, adding no new failure reason. (Backlog entry: "a named module constant for the most pages one lookup may fetch, for example 50 pages of 100 voices. Reaching the cap should end the walk and match the voices collected so far".)
4. A walk served endlessly distinct cursors makes exactly 50 requests. (Backlog entry: "serves pages with endlessly distinct cursors and asserts the call count equals the cap".)
5. The module comment describes the stops: a missing cursor, a cursor already sent, and the page cap. (Backlog entry: "Update the module comment so it describes exactly these two stops".)

## Design decisions

- `resolveVoiceId` in `src/tts/providers/elevenlabs-voices.ts` keeps a `Set<string>` of every `next_page_token` it has sent and ends the walk when the next page's token is already in it, in place of the `page.nextToken !== token` comparison. The immediate repeat is a special case of this, so the existing immediate-repeat test keeps passing.
- A module constant `MAX_VOICE_PAGES = 50` bounds the walk. At `page_size=100` that is 5,000 voices, far above a typical account's library, and it bounds the worst case by request count rather than by time, since each request keeps its own 300-second signal.
- The `do … while` becomes a counted loop that fetches at most `MAX_VOICE_PAGES` pages and breaks on a missing or already-sent cursor. The constant stays module-private; the cap test asserts the literal 50, which also pins the value.
- Hitting the cap or a repeated cursor adds no new reason: the walk falls through to the existing no-match, one-match, and many-match handling with what it collected.
- `fetchPage` and `decodePage` do not change. The file stays well under the 200-line limit.

## Preserved behavior

1. A repeat of the cursor just sent still ends the walk after two requests; it must not request a third page. Test: "stops when has_more is true and the token repeats the one just sent" in `src/tts/providers/elevenlabs-voices.test.ts`.
2. `has_more: false` still stops after one page even with a token present. Test: "stops after one page when has_more is false".
3. A missing, empty, or non-string cursor with `has_more: true` still stops after one page. Test: "stops when has_more is true and the token is %s".
4. Following a new cursor still sends it as `next_page_token` and matches on the second page. Test: "follows next_page_token to an exact case-insensitive match on the second page".
5. A voice seen on two pages still counts once. Test: "counts a voice seen on two pages once".

## Assumptions

1. The walk's only stop today is a missing token or one equal to the token just sent: `src/tts/providers/elevenlabs-voices.ts:18` `token = page.nextToken !== undefined && page.nextToken !== token ? page.nextToken : undefined;`.
2. `decodePage` already maps `has_more` other than `true`, and a missing, empty, or non-string token, to `nextToken: undefined`: `src/tts/providers/elevenlabs-voices.ts:61` `const more = body.has_more === true && typeof next === 'string' && next !== '';`.
3. Each page uses `page_size=100`: `src/tts/providers/elevenlabs-voices.ts:36` `url.searchParams.set('page_size', '100');`.
4. The test helper `serving` answers queued responses in order and throws `unexpected request` when they run out: `src/tts/providers/elevenlabs-voices.test.ts:25` `if (next === undefined) throw new Error('unexpected request');`.

## Existing functionality

1. The `page` and `serving` helpers in `src/tts/providers/elevenlabs-voices.test.ts:11` `function page(voices: Voice[], more?: { token?: unknown; hasMore?: unknown }): Response {` build cursor pages for the new tests.

## Implementation steps

1. **Bounded walk.** In `src/tts/providers/elevenlabs-voices.ts`, add `MAX_VOICE_PAGES`, replace the walk in `resolveVoiceId` with a counted loop over a set of sent cursors as decided above, and rewrite the module comment to name the three stops. Add the two tests below to `src/tts/providers/elevenlabs-voices.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.

Observable examples:

```
pages with cursors A, B, A          → three requests, resolves to the match collected
51 pages with cursors p1 … p51      → 50 requests, resolves to George found on page 1
```

## Tests

- `src/tts/providers/elevenlabs-voices.test.ts`:
  - "stops when a cursor cycles back to an earlier page": pages with tokens A, B, A, with George on one of them; resolves to George's voice ID after exactly three `fetch` calls, and the third request carries `next_page_token=B` (requirements 1, 2).
  - "stops at the page cap when every cursor is new": 51 pages, each with `has_more: true` and a distinct token, George on the first; resolves to George's voice ID after exactly 50 `fetch` calls (requirements 3, 4).
  - Every existing test stays unchanged, including "stops when has_more is true and the token repeats the one just sent" (preserved behavior 1 to 5).

## Out of scope

- `product/specs/tts.md` does not exist on this branch yet; `tts-command-elevenlabs-13-typed-command-and-help.md` creates it, so no spec is edited here.
- Pinning the API key to the ElevenLabs origin, the second backlog entry, handled by a later run.
- Any change to the request helper, the timeout, or the failure reasons.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/tts/providers/elevenlabs-voices.ts` and confirm the walk has no stop that compares only against the previous token, that `MAX_VOICE_PAGES` bounds the request count, and that the module comment names the missing-cursor, repeated-cursor, and page-cap stops. A loop that can still request a page whose cursor was sent before, or a comment that omits a stop, is a failure. No command uses the lookup yet, so there is no end-to-end check until `tts-command-elevenlabs-13-typed-command-and-help.md` lands.
