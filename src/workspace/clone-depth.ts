// How much history a workspace clone fetches, on this machine or a remote host. A shell works on the
// code as it stands, so it takes only the newest commit; a harness gets ten, enough to read what
// changed recently, and an agent run gets the same as a harness. A clone with a depth downloads the
// primary branch alone, and a fetch inside it brings in another branch or the rest of the history.
export const SHELL_CLONE_DEPTH = 1;
export const HARNESS_CLONE_DEPTH = 10;
export const AGENT_CLONE_DEPTH = HARNESS_CLONE_DEPTH;
