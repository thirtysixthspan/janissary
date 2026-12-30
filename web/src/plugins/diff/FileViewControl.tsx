import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowsUpDown } from '@fortawesome/free-solid-svg-icons';
import { errorText } from '@shared/error-text';

export function FileViewControl({ collapsed, expanded, pending, error, failure, cycle }: {
  collapsed: boolean;
  expanded: boolean;
  pending: boolean;
  error?: string;
  failure?: { reason: unknown };
  cycle(): void;
}) {
  const message = error || (failure ? errorText(failure.reason) : '');
  return (
    <span className="diff-file-view-control" onDoubleClick={(event) => event.stopPropagation()}>
      <button type="button" className="diff-view-cycle" disabled={pending} aria-busy={pending}
        aria-expanded={!collapsed}
        aria-label="Cycle file view" title={collapsed ? 'Show changed lines' : expanded ? 'Close file' : 'Show full file'}
        onClick={cycle}>
        <FontAwesomeIcon icon={faArrowsUpDown} />
      </button>
      {message && <span role="alert">Context expansion failed: {message}</span>}
    </span>
  );
}
