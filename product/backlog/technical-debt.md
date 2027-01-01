# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Share one named layout report across the browser's resize handlers, the RPC, and the server's layout cache.
Complexity: 4/10, Risk: 3/10
Name the required report fields LayoutSizes in `src/protocol/core-rpc.ts` and use that type for reportLayout. Expose it from `src/protocol.ts`, use it for the size fields of LayoutUpdate in `src/protocol/events.ts`, and import it directly in `src/controller.ts` and `src/client/layout.ts` for Controller.reportLayout and the cached report. In `web/src/shared/ws/ws.ts`, send the named object from JanusClient.reportLayout. In `web/src/useLayoutState.ts`, use one conversion for mount, reconnect and the four drag handlers, keeping the upper share equal to 100 minus the reporting height. Use LayoutUpdate in `web/src/useLayoutState.test.tsx` and update its resize, reconnect and no-echo checks. Add a reconnect case with distinct sizes and a wire assertion in `web/src/shared/ws/ws.test.ts`, which currently covers only incoming layout updates. Keep the partial updates in `web/src/App.test.tsx`, validation in `src/client-params/core.test.ts`, routing in `src/message/handler.test.ts`, cache patches in `src/client/layout.test.ts` and show output in `src/commands/layout.test.ts` passing.
The report lacks a single owner. Three declarations can drift and five positional calls have to agree on the order of four numbers. The hook test already accepts a schedules focus value that the wire type excludes. A swap of the two percentages would typecheck and give layout show the wrong sizes to replay.
A missed conversion could invert the reporting area or a partial update could overwrite another size. Distinct values in the tests expose these mistakes. The server still relies on the latest report from a connected client, so concurrent windows can report different sizes.

## deferred


## declined
