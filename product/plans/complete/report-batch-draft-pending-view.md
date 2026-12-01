# Report a batch draft save with the tab's pending batch view

**Complexity: 1/10** — ~1 added production line, 1 file, 2 requirements, 3 scenarios (p=3.31)

## Goal

The change callback's `pending` argument means the tab's pending batch view on every path that carries one, but a batch draft save passes `undefined` there. A reader of the callback therefore cannot tell "the batch is still pending with a saved draft" from "the batch was cleared", so the argument has two meanings. This plan makes the draft-save path pass the tab's current pending view, so `undefined` means only "cleared", and pins that with a test. The controller already returns early on the `'draft'` reason before it reads `pending`, so its behavior does not change.

## Requirements

1. `Questions.updateDraft` in `src/questions.ts` passes the tab's current pending batch view (`this.pendingFor(tab)`) to the change callback on a draft save, with reason `'draft'` ("Report a batch draft save with the tab's pending batch view", the backlog entry on this branch).
2. A test in `src/questions.test.ts` asserts the change callback receives the pending batch view, carrying the saved draft, on a draft save.

## Design decisions

- The fix is one argument change in `updateDraft`. The reason stays `'draft'`, so the controller's early return keeps the background-tab draft silent (Preserved behavior 2).
- The expectation in `src/questions.test.ts` that pinned `undefined` for the draft argument is changed to expect the batch view. The backlog entry names that assertion, and it pinned the very meaning the entry removes.

## Preserved behavior

1. A finish or cancel still reports `undefined` as the pending argument, so the callback's "cleared" meaning is unchanged. Test: the existing finish-path assertions in `src/questions.test.ts`.
2. A draft save on a background tab still raises no notification and no unread badge. Negative assertion: a draft update must not notify or mark the tab unread. Test: `src/controller/create-managers.test.ts` "records no notification and no unread badge when a batch draft is updated on a background tab".

## Assumptions

1. `src/questions.ts` line 100 in `updateDraft` called `this.onChange(tab, undefined, 'draft')` before this change, and is the only draft-path caller.
2. `src/controller/create-managers.ts` returns before reading `pending` when the reason is `'draft'`, so passing a defined view on that path does not reach the controller's notification logic.
