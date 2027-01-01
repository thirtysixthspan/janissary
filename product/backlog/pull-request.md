<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The socket test frame normalizer still lets a frame params field named t override its method kind, unlike the fixed browser frame rebuild.
Severity: 1/10, Risk: 1/10
The browser rebuild in web/src/shared/ws/ws.ts now spreads params first and sets t from the frame method last, so a params field named t can never override the method kind, and web/src/shared/ws/ws.test.ts pins both the unknown-method and known-method cases. The matching rebuild in the serverEventOf helper in src/index.test.ts still builds the event as { t: f.method, ...params }, so for a notification frame whose params carry their own t field the helper normalizes it under params.t while the production client dispatches it under the method name. No server frame carries such a params field today, since encodeServerEventNotification in src/client/message.ts strips the event discriminant into the method and no server event carries another t field, and the existing socket cases cover only ordinary notification frames and id-bearing responses through this helper; no case feeds it a params.t frame.
The helper is test-only and unreachable with frames the server sends today, but it now disagrees with the production rebuild it mirrors, so a future socket case written against it for a params.t frame would assert on the wrong event kind and could pass or fail for the wrong reason.

