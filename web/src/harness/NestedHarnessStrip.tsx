import React, { useRef } from 'react';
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
  const { parent, siblings, children } = entries;
  const stripRef = useRef<HTMLElement>(null);
  const siblingReorder = useNestedStripReorder(siblings, stripRef, '[data-nested-sibling-open]', onReorderSibling);
  const childReorder = useNestedStripReorder(children, stripRef, '[data-nested-child-open]', onReorderSibling);
  if (!parent && siblings.length === 0 && children.length === 0) return null;
  return (
    <nav
      ref={stripRef}
      onKeyDown={(event) => {
        siblingReorder.onKeyDown(event);
        childReorder.onKeyDown(event);
      }}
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
            title={parent.fullName}
            aria-label={parent.fullName}
            onClick={() => onOpen(parent.label)}
          >
            <EntryLabel entry={parent} />
          </button>
        </span>
      )}
      {parent && siblings.length > 0 && (
        <span className="nested-divider" aria-hidden="true" />
      )}
      {siblings.map((sibling, index) => {
        const dragTransform = siblingReorder.transformFor(index);
        const identity = sibling.tabIdentity ?? sibling.label;
        return (
          <span
            key={identity}
            className={`tab nested-entry${dragTransform ? dragTransform.dragged ? ' dragging' : ' shifting' : ''}`}
            style={{
              borderTopColor: sibling.groupColor,
              transform: dragTransform ? `translate(${dragTransform.x}px, ${dragTransform.y}px)` : undefined,
            }}
          >
            <button
              type="button"
              className="nested-open"
              data-nested-sibling-open=""
              data-nested-kind="sibling"
              data-nested-label={sibling.label}
              title={sibling.fullName}
              aria-label={sibling.fullName}
              onMouseDown={(event) => siblingReorder.begin(index, event)}
              onClick={(event) => {
                if (siblingReorder.consumeSuppressedClick(event.detail)) return;
                onOpen(sibling.label);
              }}
            >
              <EntryLabel entry={sibling} />
            </button>
          </span>
        );
      })}
      {(parent !== undefined || siblings.length > 0) && children.length > 0 && (
        <span className="nested-divider" aria-hidden="true" />
      )}
      {children.map((child, index) => {
        const dragTransform = childReorder.transformFor(index);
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
              title={child.fullName}
              aria-label={child.fullName}
              onMouseDown={(event) => childReorder.begin(index, event)}
              onClick={(event) => {
                if (childReorder.consumeSuppressedClick(event.detail)) return;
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
