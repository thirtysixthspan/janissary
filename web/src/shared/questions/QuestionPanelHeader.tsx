import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { rollDownIcon, rollUpIcon } from '../icons';
import { formTabStops } from './form-tab-stops';

type Properties = {
  collapsed: boolean;
  barText: string;
  tabLabel: string;
  onToggle: () => void;
  buttonRef: React.RefObject<HTMLButtonElement | null>;
  cancelRef: React.RefObject<HTMLButtonElement | null>;
  formWrapperRef: React.RefObject<HTMLDivElement | null>;
  onContentKeyDown: React.KeyboardEventHandler<HTMLElement>;
};

export function QuestionPanelHeader({ collapsed, barText, tabLabel, onToggle, buttonRef, cancelRef, formWrapperRef, onContentKeyDown }: Properties) {
  const label = collapsed ? 'Roll down question' : 'Roll up question';
  const onRowDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    onToggle();
  };
  const onRowMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    event.preventDefault();
  };
  const onButtonKeyDown: React.KeyboardEventHandler<HTMLButtonElement> = (event) => {
    onContentKeyDown(event);
    if (collapsed || event.key !== 'Tab') return;
    const target = event.shiftKey
      ? cancelRef.current
      : (formWrapperRef.current ? formTabStops(formWrapperRef.current)[0] : undefined);
    if (!target) return;
    event.preventDefault();
    target.focus();
  };
  return (
    <div
      className="question-panel-header"
      {...(collapsed ? {} : { 'data-claims-shift-tab': true })}
      {...(collapsed ? { 'data-collapsed-question': tabLabel } : {})}
      onDoubleClick={onRowDoubleClick}
      onMouseDown={onRowMouseDown}
    >
      {collapsed && <span className="question-panel-bar-text">{barText}</span>}
      <button
        type="button"
        className="question-panel-collapse-button"
        ref={buttonRef}
        aria-expanded={!collapsed}
        aria-label={label}
        title={label}
        onClick={onToggle}
        onKeyDown={onButtonKeyDown}
      >
        <FontAwesomeIcon icon={collapsed ? rollDownIcon : rollUpIcon} />
      </button>
    </div>
  );
}
