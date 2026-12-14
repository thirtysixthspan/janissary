import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { statusDotIcon, unreadIcon } from '../shared/icons';
import type { NestedStripEntriesView, NestedStripEntryView } from './nested-strip-entries';
import { useNestedStripReorder, type NestedStripReorderIntent } from './useNestedStripReorder';

type Properties = {
  entries: NestedStripEntriesView;
  onOpen: (label: string) => void;
  onClose: (label: string, hadFocus: boolean) => void;
  onReorderSibling?: NestedStripReorderIntent;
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

export function NestedHarnessStrip({ entries, onOpen, onClose, onReorderSibling }: Properties) {
  const { parent, children } = entries;
  const reorder = useNestedStripReorder(children, onReorderSibling);
  if (!parent && children.length === 0) return null;
  return (
    <nav
      ref={reorder.stripRef}
      onKeyDown={reorder.onKeyDown}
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
            data-nested-kind="parent"
            data-nested-label={parent.label}
            title={`Parent: ${parent.displayName}`}
            aria-label={`Parent: ${parent.displayName}`}
            onClick={() => onOpen(parent.label)}
          >
            <EntryLabel entry={parent} />
          </button>
        </span>
      )}
      {children.map((child, index) => {
        const dragTransform = reorder.transformFor(index);
        const identity = child.tabIdentity ?? child.label;
        return (
          <span
            key={identity}
            className={`tab nested-entry${dragTransform ? dragTransform.dragged ? ' dragging' : ' shifting' : ''}`}
            style={{
              borderTopColor: child.groupColor,
              transform: dragTransform ? `translate(${dragTransform.x}px, ${dragTransform.y}px)` : undefined,
            }}
          >
            <button
              key={`${identity}-open`}
              type="button"
              className="nested-open"
              data-nested-child-open=""
              data-nested-kind="open"
              data-nested-label={child.label}
              title={child.displayName}
              aria-label={child.displayName}
              onMouseDown={(event) => reorder.begin(index, event)}
              onClick={(event) => {
                if (reorder.consumeSuppressedClick(event.detail)) return;
                onOpen(child.label);
              }}
            >
              <EntryLabel entry={child} />
            </button>
            <button
              key={`${identity}-close`}
              type="button"
              className="tab-close"
              data-nested-kind="close"
              data-nested-label={child.label}
              title={`Close ${child.displayName}`}
              aria-label={`Close ${child.displayName}`}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => onClose(child.label, event.currentTarget === document.activeElement)}
            >
              ×
            </button>
          </span>
        );
      })}
    </nav>
  );
}
