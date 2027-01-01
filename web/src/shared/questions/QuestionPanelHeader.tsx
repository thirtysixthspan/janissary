import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { rollDownIcon, rollUpIcon } from '../icons';

type Properties = {
  collapsed: boolean;
  barText: string;
  onToggle: () => void;
  buttonRef: React.RefObject<HTMLButtonElement | null>;
};

export function QuestionPanelHeader({ collapsed, barText, onToggle, buttonRef }: Properties) {
  const label = collapsed ? 'Roll down question' : 'Roll up question';
  const onRowDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    onToggle();
  };
  const onRowMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    event.preventDefault();
  };
  return (
    <div className="question-panel-header" onDoubleClick={onRowDoubleClick} onMouseDown={onRowMouseDown}>
      {collapsed && <span className="question-panel-bar-text">{barText}</span>}
      <button
        type="button"
        className="question-panel-collapse-button"
        ref={buttonRef}
        aria-expanded={!collapsed}
        aria-label={label}
        title={label}
        onClick={onToggle}
      >
        <FontAwesomeIcon icon={collapsed ? rollDownIcon : rollUpIcon} />
      </button>
    </div>
  );
}
