import React from 'react';

type Properties = {
  selectAllVisible: boolean;
  onSelectAll: () => void;
  onClearAll: () => void;
};

export function PickActions({ selectAllVisible, onSelectAll, onClearAll }: Properties) {
  return (
    <div className="pick-question-actions">
      {selectAllVisible && (
        <button className="modal-button" type="button" onClick={onSelectAll}>Select all</button>
      )}
      <button className="modal-button" type="button" onClick={onClearAll}>Clear all</button>
    </div>
  );
}
