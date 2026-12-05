# Recheck the text policy for editor references served with a non-text content type

**Complexity: 3/10** — ~8 added lines in 2 production files, 5 requirements and 6 scenarios (p=4.53).

## Goal

The `/open/<id>` route rechecks the editor text policy at serve time only when the response content type starts with `text/`. The editor opener also owns `.json` and `.xml`, which `src/serve-static.ts` serves as `application/json` and `application/xml`, so an editor reference to one of those files never reaches the recheck. A file that has become invalid UTF-8, holds NUL bytes, or outgrew the editor ceiling is then streamed as a successful document. Decide whether to recheck from the editor's own text-extension claim rather than from the content type, so every text editor reference gets the serve-time check while video and image references keep their range-serving behavior.

## Requirements

1. A registered reference to a file whose extension is claimed by the plain-text editor is rechecked against the editor text policy at serve time even when its content type is not `text/`, including `application/json` and `application/xml`.
2. When such a target no longer satisfies the policy, the route answers 403 with the same refusal reason `classifyTextFile` returns, before any body is written.
3. When such a target still satisfies the policy, the route answers 200 with the unchanged body, headers and byte-range behavior.
4. A target that has disappeared before the fetch still answers 404 from the route's existing stat guard, ahead of the policy recheck.
5. References whose extensions belong to a binary viewer or plugin, such as video and image references, never enter the text-policy branch and keep their original status, body and range behavior.

## Design decisions

- Ask the editor opener whether a path is one of its text files instead of inspecting the response content type. The editor already declares `EXTENSIONS` in `src/openers/editor.ts`, and `src/serve-static.ts` deliberately gives some of those extensions non-`text/` MIME types, so the declaration is the signal the finding asks for. See assumptions 1 and 2.
- Export one predicate from `src/openers/editor.ts` rather than the mutable extension array, keeping the case-insensitive extension lookup beside the declaration it reads. See assumption 1.
- Keep the recheck inside `serveOpenFile` after the successful `stat` and before any range or whole-body write, reusing `classifyTextFile` and its 403 refusal body unchanged. See assumption 3.
- Leave `src/serve-static.ts` alone: it still derives content type from the extension and keeps the token check and registered-file allow-list, and the route no longer infers policy from that content type. See assumption 4.
- Do not add a registry field or a new route parameter. The registered reference already carries the path, and the editor's extension claim identifies which text files the policy covers.

## Preserved behavior

1. Range serving of a video reference — `answers a satisfiable Range with 206, Content-Range, and just that slice` in `src/open/route.test.ts` keeps passing; a `.mp4` reference must never enter the policy branch.
2. A missing registered file — `answers 404 when the registered file no longer exists` in `src/open/route.test.ts` keeps passing; the stat guard stays ahead of the recheck.
3. The token and allow-list gate — `refuses an /open/ request with no token, and 404s an unregistered id with one` in `src/index.test.ts` keeps passing; the recheck stays inside the already-authorized route.
4. The shared classifier's refusals — `classifyTextFile` cases in `src/mcp/file-target.test.ts` keep passing; the route keeps calling that same function and returning its reason verbatim.

## Assumptions

1. `src/openers/editor.ts:14` declares `const EXTENSIONS = [` including `'.json'` at line 16 and `'.xml'` at line 26, with `'.mp4'` and image extensions absent.
2. `src/serve-static.ts:23-28` maps `'.json'` to `'application/json'` and `'.xml'` to `'application/xml'`, while the plain-text extensions map to `'text/plain; charset=utf-8'`.
3. `src/open/route.ts:35-42` stats the target first and answers 404 when it is gone, and `src/mcp/file-target.ts:26` exports `classifyTextFile(filePath)` returning `{ ok: true, ... }` or `{ ok: false, reason }`.
4. `src/serve-static.ts:60-66` checks the session token, resolves the id through the allow-list, and derives `content-type` before calling the route; the route never widens what that gate admits.

## Existing functionality

1. `src/openers/editor.ts:14` `EXTENSIONS` — the editor's own list of text file extensions, reused as the serve-time policy signal.
2. `src/mcp/file-target.ts:26` `classifyTextFile` — the shared text, NUL, regular-file and 16 MiB policy, reused for the serve-time recheck and its refusal reason.
3. `src/open/route.ts:31` `serveOpenFile` — the authorized registered-file serve path with its stat, range and streaming behavior.
4. `src/open/route.test.ts` `registered editor reference policy` — the existing serve-time recheck test harness, extended for the non-text content type case.

## Implementation steps

1. Add and export a predicate in `src/openers/editor.ts` next to `EXTENSIONS` that lowercases a path's extension and reports whether it is one of the editor's declared text files. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. In `src/open/route.ts`, import that predicate and replace the `headers['content-type']?.startsWith('text/')` gate with it, leaving the `stat` 404 guard, the `classifyTextFile` call, and the 403 response with its reason exactly as they are. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/open.md`'s paragraph about serve-time text-policy checks to say the check follows the editor's text file types rather than the response content type, naming JSON and XML as covered. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. The editor already reports a failed fetch; this only makes more editor references report that failure instead of loading bad bytes.

## Tests

- `src/open/route.test.ts` `registered editor reference policy` — keep the existing text case that serves 200 and then refuses invalid UTF-8 with `Not a text file` unchanged.
- `src/open/route.test.ts` — add a case that drives `serveOpenFile` with an `application/json` editor reference whose target becomes invalid UTF-8 and asserts 403 with `Not a text file`, covering requirements 1 and 2.
- `src/open/route.test.ts` — add a case that serves a video reference with byte bytes that violate the text policy and asserts the original 200 status, content type and body, covering requirement 5.
- `src/open/route.test.ts` — the existing range, 416, 404 and stream-teardown cases keep covering requirements 3 and 4.
- `src/index.test.ts` — the token and allow-list cases keep covering the preserved gate.

## Out of scope

- Changing the content types derived in `src/serve-static.ts` or the registered-file allow-list.
- Changing `classifyTextFile`, the editor size ceiling, or the classifier's unit coverage.
- Making the serve-time recheck asynchronous or size-first; that is a separate backlog finding.
- Applying the check to non-editor binary viewers, or to user or developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `src/open/route.ts` beside `src/openers/editor.ts` and confirm the gate now comes from the editor's extension declaration, that no response body is written before a refusal, and that a video reference still serves its original bytes. Confirm the new JSON case would fail before the change: with the old content-type gate an invalid UTF-8 `.json` reference answers 200 with the bad bytes instead of 403, while the video case stays 200 in both versions.
