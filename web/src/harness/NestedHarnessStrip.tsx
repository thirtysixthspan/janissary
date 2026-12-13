import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { statusDotIcon, unreadIcon } from '../shared/icons';
import type { NestedStripEntriesView, NestedStripEntryView } from './nested-strip-entries';

type Properties = {
  entries: NestedStripEntriesView;
  onOpen: (label: string) => void;
  onClose: (label: string, hadFocus: boolean) => void;
};

function EntryLabel({ entry }: { entry: NestedStripEntryView }) {
  return (
    <>
      <span className={`dot${entry.busy ? ' busy' : ''}`} style={{ color: entry.dotColor }}>
        <FontAwesomeIcon icon={statusDotIcon} />
      </span>
      <span>{entry.visibleName}</span>
      {entry.hasUnread && (
        <span className="tab-badge" role="img" aria-label="unread">
          <FontAwesomeIcon icon={unreadIcon} />
        </span>
      )}
    </>
  );
}

export function NestedHarnessStrip({ entries, onOpen, onClose }: Properties) {
  const { parent, children } = entries;
  if (!parent && children.length === 0) return null;
  return (
    <nav
      className="tabstrip nested-harness-strip"
      aria-label="Related harnesses"
      data-claims-shift-tab
      data-nested-strip
    >
      {parent && (
        <span className="tab nested-entry" style={{ borderTopColor: parent.groupColor }}>
          <button
            type="button"
            className="nested-open"
            title={`Parent: ${parent.displayName}`}
            aria-label={`Parent: ${parent.displayName}`}
            onClick={() => onOpen(parent.label)}
          >
            <EntryLabel entry={parent} />
          </button>
        </span>
      )}
      {children.map((child) => (
        <span key={child.label} className="tab nested-entry" style={{ borderTopColor: child.groupColor }}>
          <button
            type="button"
            className="nested-open"
            title={child.displayName}
            aria-label={child.displayName}
            onClick={() => onOpen(child.label)}
          >
            <EntryLabel entry={child} />
          </button>
          <button
            type="button"
            className="tab-close"
            title={`Close ${child.displayName}`}
            aria-label={`Close ${child.displayName}`}
            onClick={(event) => onClose(child.label, event.currentTarget === document.activeElement)}
          >
            ×
          </button>
        </span>
      ))}
    </nav>
  );
}
