// The git feature's two subprocess bounds, in a leaf module with no process imports so
// synchronous readers can take the read bound without pulling in the async runner.
export const GIT_COMMAND_TIMEOUT_MS = 600_000;
export const GIT_READ_TIMEOUT_MS = 60_000;
