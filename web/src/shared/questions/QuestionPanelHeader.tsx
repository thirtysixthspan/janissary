import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { rollDownIcon, rollUpIcon } from '../icons';

type Properties = {
  collapsed: boolean;
  onToggle: () => void;
  buttonRef: React.RefObject<HTMLButtonElement | null>;
};

export function QuestionPanelHeader({ collapsed, onToggle, buttonRef }: Properties) {
  const label = collapsed ? 'Roll down question' : 'Roll up question';
  return (
    <div className="question-panel-header">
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
