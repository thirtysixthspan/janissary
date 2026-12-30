import type { DiffFile } from '@shared/plugins/diff/shared';
import { oversizedLines } from './size-cap';
import { isWholeFileChange } from './whole-file';

const FULL_FILE_CONTEXT = 1_000_000;

export function isFullFileContext(lines: number | undefined): boolean {
  return lines === FULL_FILE_CONTEXT;
}

export function startsCollapsed(file: DiffFile): boolean {
  return isWholeFileChange(file) || oversizedLines(file) > 0;
}

export function nextFileView(file: DiffFile, collapsed: boolean) {
  if (file.expandingContext) return 'wait';
  if (collapsed) return 'open';
  if (isFullFileContext(file.contextLines)) return 'compact';
  if (file.binary || file.added || file.deleted || file.hunks.length === 0) return 'close';
  return 'expand';
}
