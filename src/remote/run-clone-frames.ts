// The run-clone request and its answer, in their own module the way `sql-frames.ts` holds the SQL
// family: `protocol-frames.ts` composes them into the frame unions, and the channel's request code
// imports the action type directly.
export type RemoteRunCloneAction = 'create' | 'release';

// Three mutually exclusive answers: a directory for a create, nothing for a release, or an error.
// Spelling the alternatives in the type keeps a directory-plus-error reply unrepresentable.
export type RemoteRunCloneResult =
  | { dir: string; error?: never }
  | { error: string; dir?: never }
  | { dir?: never; error?: never };
