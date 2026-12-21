export type HarnessTabRuntimeState = {
  // Whether this harness tab is currently held at a permission gate the user has to answer. A screen
  // state, so it survives only if the observation writes it down: `src/harness/busy-status.ts` records
  // it from each capture, together with whether the application is answering the gate itself. A gate
  // auto-approve is clearing, and a tab parked on a scheduled resume, are not waiting on anybody, so
  // they are recorded as false — the launcher's needs-you tier reads this and must not be raised for a
  // prompt nobody has to read. A remote harness's transition says only "idle and badged" and leaves it
  // alone. In-memory only.
  gateNeedsUser?: boolean;
  // A harness tab's pending idle escalation, owned by `src/harness/idle-notification.ts`.
  idleEscalation?: NodeJS.Timeout;
  recheckBusyDelegation?: (delivered: boolean) => void;
};
