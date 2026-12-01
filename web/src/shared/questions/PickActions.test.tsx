import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PickActions } from './PickActions';

function renderActions(selectAllVisible: boolean) {
  const onSelectAll = vi.fn();
  const onClearAll = vi.fn();
  render(<PickActions selectAllVisible={selectAllVisible} onSelectAll={onSelectAll} onClearAll={onClearAll} />);
  return { onSelectAll, onClearAll };
}

describe('PickActions', () => {
  it('shows Select all and Clear all when Select all is visible', () => {
    renderActions(true);

    expect(screen.getByRole('button', { name: 'Select all' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument();
  });

  it('hides Select all but keeps Clear all when Select all is not visible', () => {
    renderActions(false);

    expect(screen.queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument();
  });

  it('calls each handler once for its own button', () => {
    const { onSelectAll, onClearAll } = renderActions(true);

    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(onSelectAll).toHaveBeenCalledOnce();
    expect(onClearAll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onClearAll).toHaveBeenCalledOnce();
    expect(onSelectAll).toHaveBeenCalledOnce();
  });
});
