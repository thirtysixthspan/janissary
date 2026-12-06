import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { TerminalCard } from './TerminalCard';
import type { PtyActions } from '../terminal/pty-actions';

vi.mock('../terminal/useXterm', () => ({
  useXterm: vi.fn(() => ({ focus: () => {}, selection: { view: null, holds: () => false, text: () => '', clear: () => {} } })),
}));

import { useXterm } from '../terminal/useXterm';
const mockedUseXterm = useXterm as ReturnType<typeof vi.fn>;

function fakeActions(overrides: Partial<PtyActions> = {}): PtyActions {
  return {
    attach: vi.fn(() => () => {}), input: vi.fn(), resize: vi.fn(), resync: vi.fn(), onReconnect: vi.fn(() => () => {}),
    reportColors: vi.fn(), kill: vi.fn(), ...overrides,
  };
}

describe('TerminalCard', () => {
  it('renders the held selection over the card body', () => {
    mockedUseXterm.mockImplementationOnce(() => ({
      focus: () => {},
      selection: { view: { snapshot: ['aa bb', 'cc dd'], anchor: { col: 0, row: 0 }, head: { col: 2, row: 1 } } },
    }));
    const { container } = render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'running', exitCode: undefined }} actions={fakeActions()} />);
    const overlay = container.querySelector('.terminal-selection-overlay');
    expect(overlay).not.toBeNull();
    expect(container.querySelector('.body')!.contains(overlay)).toBe(true);
    expect(container.querySelectorAll('.editor-sel').length).toBeGreaterThan(0);
  });

  it('renders the program name', () => {
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'npm start', status: 'running', exitCode: undefined }} actions={fakeActions()} />);
    expect(screen.getByText(/npm start/)).toBeInTheDocument();
  });

  it('renders "running" status', () => {
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'running', exitCode: undefined }} actions={fakeActions()} />);
    expect(screen.getByText('running')).toBeInTheDocument();
  });

  it('renders exited status with exit code', () => {
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'exited', exitCode: 1 }} actions={fakeActions()} />);
    expect(screen.getByText('exited (1)')).toBeInTheDocument();
  });

  it('renders exited status without exit code', () => {
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'exited', exitCode: undefined }} actions={fakeActions()} />);
    expect(screen.getByText('exited')).toBeInTheDocument();
  });

  it('shows maximize button initially and toggles to restore on click', () => {
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'running', exitCode: undefined }} actions={fakeActions()} />);
    const button = screen.getByText('maximize');
    expect(button).toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.getByText('restore')).toBeInTheDocument();
  });

  it('shows kill button when not exited', () => {
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'running', exitCode: undefined }} actions={fakeActions()} />);
    expect(screen.getByText('kill')).toBeInTheDocument();
  });

  it('hides kill button when exited', () => {
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'exited', exitCode: 0 }} actions={fakeActions()} />);
    expect(screen.queryByText('kill')).not.toBeInTheDocument();
  });

  it('sends ptyKill with the pty id when kill is clicked', () => {
    const kill = vi.fn();
    const actions = fakeActions({ kill });
    render(<TerminalCard entry={{ ptyId: 'my-pty', program: 'test', status: 'running', exitCode: undefined }} actions={actions} />);
    fireEvent.click(screen.getByText('kill'));
    expect(kill).toHaveBeenCalledWith('my-pty');
  });

  it('applies the maximized class when toggled', () => {
    const { container } = render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'running', exitCode: undefined }} actions={fakeActions()} />);
    expect(container.querySelector('.terminal-card.maximized')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('maximize'));
    expect(container.querySelector('.terminal-card.maximized')).toBeInTheDocument();
  });

  it("passes the card's exited value to useXterm so a cleared card's layer drops its view", () => {
    mockedUseXterm.mockClear();
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'running', exitCode: undefined }} actions={fakeActions()} />);
    expect(mockedUseXterm.mock.calls[0][0].exited).toBe(false);
    mockedUseXterm.mockClear();
    render(<TerminalCard entry={{ ptyId: 'p2', program: 'test', status: 'exited', exitCode: 0 }} actions={fakeActions()} />);
    expect(mockedUseXterm.mock.calls[0][0].exited).toBe(true);
  });

  it('passes a keyFilter that lets Ctrl+T through and blocks shift/ctrl chords', () => {
    mockedUseXterm.mockClear();
    render(<TerminalCard entry={{ ptyId: 'p1', program: 'test', status: 'running', exitCode: undefined }} actions={fakeActions()} />);
    const opts = mockedUseXterm.mock.calls[0][0];
    const filter = opts.keyFilter as (e: KeyboardEvent) => boolean;

    expect(filter(new KeyboardEvent('keyup', { key: 'a' }))).toBe(true);
    expect(filter(new KeyboardEvent('keydown', { key: 'a' }))).toBe(true);
    expect(filter(new KeyboardEvent('keydown', { key: 't', ctrlKey: true }))).toBe(true);
    expect(filter(new KeyboardEvent('keydown', { key: 'T', ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(filter(new KeyboardEvent('keydown', { key: 'a', shiftKey: true }))).toBe(false);
    expect(filter(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }))).toBe(false);
    expect(filter(new KeyboardEvent('keydown', { key: 'ArrowLeft', ctrlKey: true }))).toBe(false);
    expect(filter(new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: true }))).toBe(false);
    expect(filter(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true }))).toBe(false);
    expect(filter(new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true }))).toBe(false);
  });
});
