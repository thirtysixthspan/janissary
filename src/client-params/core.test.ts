import { describe, expect, it } from 'vitest';
import { CORE_PARAMS } from './core.js';

const PALETTE = Array.from({ length: 16 }, () => '#000000');
const COLORS = { id: 'p1', fg: '#ffffff', bg: '#000000' };

// One row per method: the params the client actually sends, and the mistyped variants that used to
// reach the dispatcher and be read at their declared type anyway.
const CASES: Array<[keyof typeof CORE_PARAMS, Record<string, unknown>, Array<Record<string, unknown>>]> = [
  ['command', { text: 'help' }, [{}, { text: 7 }, { text: null }]],
  ['setActiveTab', { index: 0 }, [{}, { index: '0' }, { index: 1.5 }]],
  ['focusTab', { label: 'one' }, [{}, { label: 3 }]],
  ['closeTab', { label: 'one' }, [{}, { label: 2 }, { index: 2 }, { label: 'one', terminalExited: 2 }]],
  ['renameTab', { index: 0, title: 'one' }, [{ index: 0 }, { index: 0, title: 1 }, { title: 'one' }]],
  ['editQueuedCommand', { index: 0, text: 'ls', tab: 'shell1' }, [{ index: 0 }, { index: 0, text: [] }, { index: 0, text: 'ls', tab: 3 }]],
  ['deleteQueuedCommand', { index: 1, tab: 'shell1' }, [{ index: true }, { index: 1, tab: null }]],
  ['moveTab', { dir: -1 }, [{ dir: 0 }, { dir: '1' }, {}]],
  ['moveTabToOtherPane', { index: 0 }, [{ index: null }]],
  ['reorderTab', { dir: 1 }, [{ dir: 2 }]],
  ['reorderTabTo', { from: 0, to: 3 }, [{ from: 0 }, { from: '0', to: 3 }]],
  ['answerQuestion', { tab: 'one', id: 'q1', answer: 'yes' }, [
    { tab: 'one', id: 'q1' },
    { tab: 'one', id: 'q1', answer: 7 },
    { tab: 'one', id: 'q1', answer: ['yes', 7] },
    { tab: 'one', id: 'q1', answer: { release: 7 } },
  ]],
  ['updateQuestionDraft', {
    tab: 'one', id: 'question-1', step: 1, answers: { release: 'stable', sections: ['Intro'] },
  }, [
    { tab: 'one', id: 'question-1', step: 1 },
    { tab: 'one', id: 'question-1', step: 1.5, answers: { release: 'stable' } },
    { tab: 'one', id: 'question-1', step: 1, answers: { release: 7 } },
    { tab: 'one', id: 'question-1', step: 1, answers: ['stable'] },
  ]],
  ['complete', { text: 'shell RE', cursor: 8 }, [{ text: 'shell RE' }, { text: 'shell RE', cursor: '8' }]],
  ['resize', { cols: 80, rows: 24 }, [{ cols: 80 }, { cols: '80', rows: 24 }]],
  ['ptyInput', { id: 'p1', data: 'ls\n' }, [{ id: 'p1' }, { id: 1, data: '' }]],
  ['ptyResize', { id: 'p1', cols: 80, rows: 24 }, [{ id: 'p1', cols: 80 }, { id: 'p1', cols: 80, rows: null }]],
  ['ptyKill', { id: 'p1' }, [{}, { id: 1 }]],
  ['reportLayout', { sidebarLeft: 240, sidebarRight: 300, tabAreaPct: 62.5, splitPct: 50 }, [
    { sidebarLeft: '240', sidebarRight: 300, tabAreaPct: 62.5 },
    { sidebarLeft: 240, sidebarRight: 300 },
    { sidebarLeft: NaN, sidebarRight: 300, tabAreaPct: 62.5 },
    { sidebarLeft: 240, sidebarRight: 300, tabAreaPct: 62.5, splitPct: Infinity },
  ]],
  ['reportBlockedCommand', { text: 'theme', tab: 'shell1' }, [
    {},
    { text: 'theme' },
    { tab: 'shell1' },
    { text: 7, tab: 'shell1' },
    { text: 'theme', tab: null },
  ]],
  ['setDock', { index: 0, dock: null }, [{ index: 0 }, { index: 0, dock: 'centre' }]],
  ['launchShellFor', { label: 'one' }, [{ label: [] }]],
  ['openDiffFor', { label: 'one' }, [{ label: [] }]],
  ['openTranscriptFileFor', { label: 'one' }, [{ label: 0 }]],
  ['openAcpTranscript', { acpRef: { scope: 'tab', label: 'one', role: 'ask' } }, [
    {},
    { acpRef: { scope: 'tab' } },
    { acpRef: { scope: 'window', label: 'one' } },
    { acpRef: { scope: 'editor', label: 'one' } },
    { acpRef: 'one' },
    { acpRef: { scope: 'tab', label: 'one' } },
    { acpRef: { scope: 'tab', label: 'one', role: '' } },
    { acpRef: { scope: 'tab', label: 'one', role: ' '.repeat(3) } },
  ]],
  ['openConnectionRecord', { tab: 'one', recordId: 'record-1' }, [
    {},
    { tab: 'one' },
    { tab: 1, recordId: 'record-1' },
    { tab: 'one', recordId: 1 },
    { tab: 'one', recordId: 'record-1', acpRef: { scope: 'tab', label: 'one', role: 'ask' } },
    { tab: 'one', acpRef: { scope: 'monitor', name: 'watch' } },
    { tab: 'one', acpRef: { scope: 'editor', label: 'one', persona: 'critic' } },
    { tab: 'one', acpRef: { scope: 'tab', label: 'other', role: 'ask' } },
    { tab: 'one', acpRef: { scope: 'tab', label: 'one' } },
    { tab: 'one', acpRef: { scope: 'tab', label: 'one', role: '' } },
    { tab: 'one', acpRef: { scope: 'tab', label: 'one', role: ' '.repeat(3) } },
  ]],
  ['ptyResync', { id: 'p1' }, [{}, { id: 1 }]],
  ['resetAcp', { tab: 'one' }, [{}, { tab: 1 }]],
  ['openRecordingFor', { label: 'one' }, [{}, { label: 1 }]],
  ['openMemoryFor', { label: 'one' }, [{}, { label: 1 }]],
  ['pluginTerminalAttach', { id: 'p1', tab: 'one' }, [
    { tab: 'one' },
    { id: 'p1' },
    { id: 1, tab: 'one' },
    { id: 'p1', tab: 1 },
  ]],
  ['reportTerminalColors', { ...COLORS, palette: PALETTE }, [
    { ...COLORS, palette: PALETTE.slice(1) },
    { ...COLORS, palette: [...PALETTE, '#000000'] },
    { ...COLORS, palette: [...PALETTE.slice(1), 7] },
    { fg: COLORS.fg, bg: COLORS.bg },
    { ...COLORS, id: 1 },
    { id: COLORS.id, bg: COLORS.bg },
    { ...COLORS, fg: 1 },
    { id: COLORS.id, fg: COLORS.fg },
    { ...COLORS, bg: 1 },
    { ...COLORS, palette: null },
    { ...COLORS, palette: '#'.repeat(16) },
  ]],
];

describe('core RPC params decoders', () => {
  it.each(CASES)('accepts the %s params the client sends', (method, valid) => {
    expect(CORE_PARAMS[method](valid)).toBe(true);
  });

  it.each(CASES)('rejects malformed %s params', (method, _valid, invalid) => {
    for (const params of invalid) expect(CORE_PARAMS[method](params)).toBe(false);
  });

  it('accepts a string list answer on answerQuestion', () => {
    expect(CORE_PARAMS.answerQuestion({ tab: 'one', id: 'q1', answer: ['yes', 'no'] })).toBe(true);
  });

  it('accepts an id-keyed answer record on answerQuestion', () => {
    expect(CORE_PARAMS.answerQuestion({
      tab: 'one', id: 'q1', answer: { release: 'stable', sections: ['Intro'] },
    })).toBe(true);
  });

  it('refuses an answer record with a value that is neither a string nor a string list', () => {
    expect(CORE_PARAMS.answerQuestion({ tab: 'one', id: 'q1', answer: { release: 7 } })).toBe(false);
    expect(CORE_PARAMS.answerQuestion({ tab: 'one', id: 'q1', answer: { sections: ['Intro', 7] } })).toBe(false);
  });

  // Built with `JSON.parse`, as the socket builds them: in an object literal `__proto__` sets the
  // prototype and creates no own key.
  it('accepts an answer record whose own __proto__ key holds a string', () => {
    const record: unknown = JSON.parse('{"__proto__":"stable"}');
    expect(CORE_PARAMS.answerQuestion({ tab: 'one', id: 'q1', answer: record })).toBe(true);
    expect(CORE_PARAMS.updateQuestionDraft({ tab: 'one', id: 'question-1', step: 1, answers: record })).toBe(true);
  });

  it('refuses an answer record whose own __proto__ key holds a number', () => {
    const record: unknown = JSON.parse('{"__proto__":7}');
    expect(CORE_PARAMS.answerQuestion({ tab: 'one', id: 'q1', answer: record })).toBe(false);
    expect(CORE_PARAMS.updateQuestionDraft({ tab: 'one', id: 'question-1', step: 1, answers: record })).toBe(false);
  });

  it('accepts terminal colors that carry no palette', () => {
    expect(CORE_PARAMS.reportTerminalColors(COLORS)).toBe(true);
  });

  it('accepts a draft update with an integer step and string or string-list answers', () => {
    expect(CORE_PARAMS.updateQuestionDraft({
      tab: 'one', id: 'question-1', step: 1, answers: { release: 'stable', sections: ['Intro'] },
    })).toBe(true);
  });

  it('refuses a draft update with a non-integer step', () => {
    expect(CORE_PARAMS.updateQuestionDraft({
      tab: 'one', id: 'question-1', step: 1.5, answers: { release: 'stable' },
    })).toBe(false);
  });

  it('accepts a queue edit or delete that names no tab', () => {
    expect(CORE_PARAMS.editQueuedCommand({ index: 0, text: 'ls' })).toBe(true);
    expect(CORE_PARAMS.deleteQueuedCommand({ index: 0 })).toBe(true);
  });

  it('accepts an optional exited terminal id on closeTab', () => {
    expect(CORE_PARAMS.closeTab({ label: 'one', terminalExited: 'pty-1' })).toBe(true);
  });

  it('accepts the monitor scope of an ACP ref', () => {
    expect(CORE_PARAMS.openAcpTranscript({ acpRef: { scope: 'monitor', name: 'watch' } })).toBe(true);
  });

  it('accepts the sibling form of reorderTabTo params', () => {
    expect(CORE_PARAMS.reorderTabTo({
      parentIdentity: 'parent', sourceIdentity: 'source', destinationIdentity: 'destination',
    })).toBe(true);
  });

  it('refuses a sibling reorderTabTo params object missing an identity', () => {
    expect(CORE_PARAMS.reorderTabTo({ parentIdentity: 'parent', sourceIdentity: 'source' })).toBe(false);
    expect(CORE_PARAMS.reorderTabTo({ sourceIdentity: 'source', destinationIdentity: 'destination' })).toBe(false);
  });

  it('refuses a sibling reorderTabTo params object with a non-string identity', () => {
    expect(CORE_PARAMS.reorderTabTo({
      parentIdentity: 'parent', sourceIdentity: 7, destinationIdentity: 'destination',
    })).toBe(false);
  });

  it('refuses a hybrid reorderTabTo params object carrying both forms', () => {
    expect(CORE_PARAMS.reorderTabTo({
      from: 0, to: 3, parentIdentity: 'parent', sourceIdentity: 'source', destinationIdentity: 'destination',
    })).toBe(false);
  });

  it('accepts a tab-scoped ACP target that names the popup-owning tab', () => {
    expect(CORE_PARAMS.openConnectionRecord({ tab: 'one', acpRef: { scope: 'tab', label: 'one', role: 'ask' } })).toBe(true);
    expect(CORE_PARAMS.openConnectionRecord({ tab: 'one', acpRef: { scope: 'tab', label: 'one', role: 'tell' } })).toBe(true);
  });

  it('accepts a roles-file role name in a tab-scoped ACP ref', () => {
    expect(CORE_PARAMS.openAcpTranscript({ acpRef: { scope: 'tab', label: 'one', role: 'review-bot' } })).toBe(true);
    expect(CORE_PARAMS.openConnectionRecord({ tab: 'one', acpRef: { scope: 'tab', label: 'one', role: 'review-bot' } })).toBe(true);
  });
});
