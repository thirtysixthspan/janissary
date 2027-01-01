import type { RemoteTargetView } from '../protocol/tab.js';
import type { FILE_NAVIGATOR_SCHEMAS } from '../protocol-schemas/file-navigator.js';
import type { RpcParams } from '../protocol-schemas/rpc-types.js';

// Which per-row detail a file navigator shows to the right of each name: none, a human-readable
// size, a last-modified timestamp, or a permission string. Cycled by the tree's own detail button,
// and set by the `files with <mode>` clause.
export type FileNavigatorDetail = RpcParams<typeof FILE_NAVIGATOR_SCHEMAS, 'fileNavigatorSetDetail'>['details'];

export type FileNavigatorRestoreHint = {
  revision: number;
  cursor?: string | null;
  anchor?: string | null;
  anchorToCursor?: boolean;
  selected?: string[] | null;
  // Set on a reveal's hint. The client holds it until the cursor row exists, moves focus once, then
  // reports it applied or dropped through `fileNavigatorRevealApplied`; the server removes this member
  // when that report arrives. Absent on an ordinary `files` hint, whose payload is unchanged.
  focus?: true;
  // The client's monotonic order for the request that produced this focus hint, echoed so the
  // navigator can drop the hint when the user pressed a row after asking for the reveal. Absent on
  // hints the server originates without a client request.
  requestOrder?: number;
};

// A single visible row in a file navigator tab (opened via `files [path]`). `path` is relative to the
// tree root — the unique key, and the argument passed to `open`/`edit` when a file row is clicked.
// Children of a directory are included only once it is expanded (present in the row list at all).
export type FileNavigatorRow = {
  path: string;
  name: string;
  depth: number;
  dir: boolean;
  expanded?: boolean;
  // Set when git considers this row changed. For a file row: its own git status — 'changed' for a
  // modified-but-unstaged or untracked file, 'staged', or 'conflict' for an unmerged path. For a
  // directory row: the highest-priority status (conflict > staged > changed) found among the
  // files beneath it, at any depth. Drives yellow/green/red coloring respectively.
  gitStatus?: 'changed' | 'staged' | 'conflict';
  // Stat values for the tab's current detail mode, absent in `name` mode and whenever the row's
  // own stat failed (a broken symlink, a path deleted mid-rebuild). `size` is in bytes and is set
  // for file rows only; `modified` is epoch milliseconds; `mode` is the raw numeric stat mode.
  size?: number;
  modified?: number;
  mode?: number;
};

// A file navigator tab's `git pull` state, driving the header pull button's working/success/failure
// signal — the file navigator's counterpart to an editor tab's `sync`.
export type FileNavigatorPullStatus = 'pulling' | 'pulled' | 'error';

// The same three-state signal for the header's commit button, which is the pull button flipped: a
// commit and push in flight, one that landed, or one that failed. Declared separately from
// `FileNavigatorPullStatus` because the two buttons settle independently and their status names read
// as what each one did.
export type FileNavigatorCommitStatus = 'committing' | 'committed' | 'error';

// A file navigator view (opened via `files [path]`). The server owns the tree — `rows` is the
// pre-flattened, already-sorted, currently-visible row list; the client never walks directories.
// `root` is display-abbreviated for the header; `absoluteRoot` is the same root unshortened, used
// client-side to resolve a dragged row's path relative to another tab's cwd. `branch` is the
// current git branch when the root sits inside a git repository, undefined otherwise.
// `waitingFor`, when set, is the absolute path the navigator is polling for (not yet created);
// `rows` stays empty until it appears.
export type FileNavigatorView = {
  root: string; absoluteRoot: string; rows: FileNavigatorRow[]; branch?: string;
  // Set when the tree reads its root over an existing remote tab's workspace channel.
  remote?: RemoteTargetView;
  // GitHub commits-page URL for the current origin/branch (see `github-url.ts`); undefined when
  // there's no github.com origin remote.
  githubUrl?: string;
  waitingFor?: string;
  // What the header's pull button is currently signalling: a pull in flight, or the outcome of one
  // that just settled. Absent is the button's resting state — no pull has run recently — which is
  // also where a settled pull returns after its brief flash (see
  // `src/file/navigator/manager/flash.ts`).
  pull?: FileNavigatorPullStatus;
  // What the header's commit button is currently signalling, on the same terms as `pull`: absent is
  // its resting state, which is also where a settled commit returns after its flash, and where a
  // commit that found nothing to commit settles straight away (see
  // `src/file/navigator/manager/flash.ts`).
  commit?: FileNavigatorCommitStatus;
  // Every file git considers changed under the tree's root, regardless of what is currently expanded
  // or visible — what the header commit button's whole-tree default message counts, since the commit
  // itself carries everything under the root and not only the rows on screen.
  changedCount?: number;
  // A `files` view clause writes this hint; the client applies it once per
  // revision (see `file/navigator/restore.ts` and `restore-command.ts`). Command hints can name
  // only the parts the command changed, leaving the rest untouched.
  restore?: FileNavigatorRestoreHint;
  // The tab's current detail mode, driving which stat value each row renders and which mode the
  // header's detail button offers next. Absent means `name`.
  details?: FileNavigatorDetail;
};
