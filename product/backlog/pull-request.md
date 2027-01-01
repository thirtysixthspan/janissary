<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* Two JanusClient tests send the identical unknown-method frame and assert the identical throw, so one of them adds no coverage.
Severity: 2/10, Risk: 2/10
This misses *Each case adds something*. In `web/src/shared/ws/ws.test.ts`, "throws on a server event kind it does not recognize instead of dropping it" and "throws naming the kind on a method frame it does not recognize" both construct a JanusClient, deliver `{jsonrpc: '2.0', method: 'phantom-event', params: {}}` through the message handler, and assert `.toThrow('Unhandled server event: phantom-event')`. Both reach the same path — `onFrame` in `web/src/shared/ws/ws.ts` builds `{t: parsed.method, ...params}` and `dispatchServerEvent` in `web/src/shared/ws/server-event-dispatch.ts` throws from its default branch — so a change that breaks or fixes that throw fails or passes both together, and neither case covers a frame shape the other does not.
The duplicate doubles the maintenance of one assertion and obscures which case owns the unknown-kind throw, with no added chance of catching a regression.



