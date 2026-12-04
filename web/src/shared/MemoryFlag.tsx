import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { tabFlagDisplay } from './tab/flag-display';

export type MemoryFlagState = 'memory' | 'memoryAbsent' | 'memoryDisconnected';

export function MemoryFlag({ flag, onOpen }: { flag?: MemoryFlagState; onOpen?: () => void }) {
  if (flag === undefined) return null;
  const display = flag === 'memory' && onOpen !== undefined
    ? tabFlagDisplay.memoryOpen
    : tabFlagDisplay[flag];
  const className = display.className === undefined ? 'tab-flag' : `tab-flag ${display.className}`;

  if (flag !== 'memory' || onOpen === undefined) {
    return (
      <span className={className} role="img" aria-label={display.label} title={display.label}>
        <FontAwesomeIcon icon={display.icon} />
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`${className} tab-memory`}
      aria-label={display.label}
      title={display.label}
      onClick={(event) => { if (event.detail === 0) onOpen(); }}
      onDoubleClick={onOpen}
    >
      <FontAwesomeIcon icon={display.icon} />
    </button>
  );
}
