import React from 'react';
import type { DiffFile } from '@shared/plugins/diff/shared';
import { HunkLines } from './HunkLines';
import { SplitHunks } from './SplitHunks';
import { isFullFileContext } from './file-view';
import { fileStatus } from './status';
import { LineCommentsProvider } from './LineCommentsProvider';
import { gutterWidth } from './gutter-width';
import { FileViewControl } from './FileViewControl';

// One changed file: its header — the path, the rename it came from, its status, its add and delete
// counts — and every hunk it holds. A deleted file's header is inert, because there is no file to
// open; a binary file's header opens the media tab its extension already opens instead. An entry that
// is not `openable` — the staged and last-commit views — opens nothing at all, the same way.
//
// `offset` is how many hunks the files above this one contribute to the walk's flat list, and a hunk
// with no lines contributes none, which is what keeps a walked index pointing at a real hunk.
export function FileEntry({
  file, collapsed, failure, onFlip, onCycle, split, openable = true, offset, walked, hasWalkedHunk,
  onSelectHunk, onOpenFile, onOpenLine, onOpenMedia,
}: {
  file: DiffFile;
  collapsed: boolean;
  failure?: { reason: unknown };
  onFlip(): void;
  onCycle(): void;
  split: boolean;
  openable?: boolean;
  offset: number;
  walked: number | null;
  hasWalkedHunk: boolean;
  onSelectHunk(index: number): void;
  onOpenFile(): void;
  onOpenLine(line: { number: number; jump: number }): void;
  onOpenMedia(): void;
}) {
  let taken = 0;
  const spots = file.hunks.map((hunk) => (hunk.lines.length === 0 ? -1 : offset + taken++));
  const status = fileStatus(file);
  const style: React.CSSProperties & { '--diff-gutter-width': string } = { '--diff-gutter-width': `${gutterWidth(file)}ch` };
  const openName = (event: React.MouseEvent) => {
    if (event.detail >= 2) return;
    if (file.binary) { onOpenMedia(); return; }
    onOpenFile();
  };
  return (
    <LineCommentsProvider>
      <div className={`diff-file${collapsed && hasWalkedHunk ? ' diff-file-walked' : ''}`} style={style}>
        <div
          className="diff-file-header"
          onDoubleClick={onFlip}
        >
          <button
            type="button"
            className="diff-file-name"
            disabled={file.deleted === true || !openable}
            title={file.path}
            onClick={file.binary ? onOpenMedia : openName}
          >
            {file.oldPath === undefined ? file.path : `${file.oldPath} → ${file.path}`}
          </button>
          <FileViewControl collapsed={collapsed} expanded={isFullFileContext(file.contextLines)}
            pending={file.expandingContext === true} error={file.contextError} failure={failure} cycle={onCycle} />
          <span className="diff-counts">
            <span className={`diff-status diff-status-${status.kind}`}>{status.label}</span>
            {file.additions > 0 && <span className="diff-added-count">+{file.additions}</span>}
            {file.deletions > 0 && <span className="diff-removed-count">−{file.deletions}</span>}
          </span>
        </div>
        {!collapsed && file.hunks.map((hunk, index) => {
          const spot = spots[index];
          const walkedHere = spot >= 0 && walked === spot;
          const shared = {
            fileName: file.path,
            oldFileName: file.oldPath ?? file.path,
            onSelect: () => { if (spot >= 0) onSelectHunk(spot); },
            // A deleted file's hunks are inert: there is no file to take the user to, and the line
            // numbers they carry are the old file's.
            onOpenLine: file.deleted || !openable ? () => {} : (line: { number: number; jump: number }) => { onOpenLine(line); },
          };
          return (
            <React.Fragment key={index}>
              {split
                ? <SplitHunks hunk={hunk} index={spot} walked={walkedHere} {...shared} />
                : <HunkLines hunk={hunk} index={spot} walked={walkedHere} {...shared} />}
            </React.Fragment>
          );
        })}
      </div>
    </LineCommentsProvider>
  );
}
