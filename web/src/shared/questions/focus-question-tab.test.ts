import { afterEach, describe, expect, it } from 'vitest';
import type { PendingBatchView, PendingQuestionView } from '@shared/protocol';
import { focusQuestionStartingControl, focusQuestionTab, restoreQuestionFocusAfterExpand } from './focus-question-tab';

afterEach(() => {
  document.body.replaceChildren();
});

function bodyWith(label: string, html: string): HTMLElement {
  const body = document.createElement('div');
  body.dataset.tabLabel = label;
  body.innerHTML = html;
  document.body.append(body);
  return body;
}

function wrapperWith(html: string): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = html;
  document.body.append(wrapper);
  return wrapper;
}

describe('focusQuestionTab', () => {
  it('focuses the xterm text area of a harness body', () => {
    bodyWith('harness-tab', '<textarea class="xterm-helper-textarea" aria-label="Terminal"></textarea>');

    expect(focusQuestionTab('harness-tab')).toBe(true);
    expect(document.activeElement).toHaveAccessibleName('Terminal');
  });

  it('prefers the command-bar text area over the terminal in a shell body', () => {
    bodyWith('shell-tab', `
      <textarea aria-label="Terminal"></textarea>
      <div data-command-bar><textarea aria-label="Command line"></textarea></div>
    `);

    expect(focusQuestionTab('shell-tab')).toBe(true);
    expect(document.activeElement).toHaveAccessibleName('Command line');
  });

  it('falls through a disabled command-bar text area to the terminal text area', () => {
    bodyWith('shell-tab', `
      <textarea aria-label="Terminal"></textarea>
      <div data-command-bar><textarea aria-label="Command line" disabled></textarea></div>
    `);

    expect(focusQuestionTab('shell-tab')).toBe(true);
    expect(document.activeElement).toHaveAccessibleName('Terminal');
  });

  it('focuses the first tabbable element when the body has no text area', () => {
    bodyWith('plain-tab', '<button type="button" tabindex="-1">Skipped</button><button type="button">Chosen</button>');

    expect(focusQuestionTab('plain-tab')).toBe(true);
    expect(document.activeElement).toHaveTextContent('Chosen');
  });

  it('focuses nothing when the body has neither a text area nor a tabbable element', () => {
    bodyWith('plain-tab', '<button type="button" tabindex="-1">Skipped</button><span>Text</span>');

    expect(focusQuestionTab('plain-tab')).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it('focuses nothing in an inert body', () => {
    const body = bodyWith('hidden-tab', '<textarea aria-label="Terminal"></textarea>');
    body.inert = true;

    expect(focusQuestionTab('hidden-tab')).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it('focuses nothing in a display-none body', () => {
    const body = bodyWith('hidden-tab', '<textarea aria-label="Terminal"></textarea>');
    body.style.display = 'none';

    expect(focusQuestionTab('hidden-tab')).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it('skips controls inside the docked question panel in the same body', () => {
    bodyWith('docked-tab', `
      <div class="question-panel"><textarea aria-label="Panel answer"></textarea><button type="button">Panel button</button></div>
      <button type="button">Behind</button>
    `);

    expect(focusQuestionTab('docked-tab')).toBe(true);
    expect(document.activeElement).toHaveTextContent('Behind');
  });

  it('focuses nothing when no body carries the label', () => {
    bodyWith('other-tab', '<textarea aria-label="Terminal"></textarea>');

    expect(focusQuestionTab('missing-tab')).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });
});

describe('focusQuestionStartingControl', () => {
  it('focuses Cancel for a single approve question', () => {
    const wrapper = wrapperWith('<button type="button">Yes</button><button type="button">No</button><button type="button">Cancel</button>');
    const cancel = wrapper.querySelectorAll<HTMLButtonElement>('button')[2];

    expect(focusQuestionStartingControl(wrapper, 'approve', true, cancel)).toBe(true);
    expect(document.activeElement).toHaveTextContent('Cancel');
  });

  it('focuses the enabled Submit for a choose with a valid answer', () => {
    const wrapper = wrapperWith(`
      <input type="radio" name="channel" checked aria-label="First">
      <input type="radio" name="channel" aria-label="Second">
      <button type="submit">Submit</button><button type="button">Cancel</button>
    `);
    const cancel = wrapper.querySelectorAll<HTMLButtonElement>('button')[1];

    expect(focusQuestionStartingControl(wrapper, 'choose', false, cancel)).toBe(true);
    expect(document.activeElement).toHaveTextContent('Submit');
  });

  it('focuses the enabled Submit for a pick with a checked choice', () => {
    const wrapper = wrapperWith(`
      <input type="checkbox" checked aria-label="Intro">
      <input type="checkbox" aria-label="Conclusion">
      <button type="submit">Submit</button><button type="button">Cancel</button>
    `);
    const cancel = wrapper.querySelectorAll<HTMLButtonElement>('button')[1];

    expect(focusQuestionStartingControl(wrapper, 'pick', false, cancel)).toBe(true);
    expect(document.activeElement).toHaveTextContent('Submit');
  });

  it.each(['choose', 'pick'] as const)('focuses the first stop for a %s with no valid answer', (kind) => {
    const inputType = kind === 'choose' ? 'radio' : 'checkbox';
    const name = kind === 'choose' ? 'name="channel"' : '';
    const wrapper = wrapperWith(`
      <input type="${inputType}" ${name} aria-label="First">
      <input type="${inputType}" ${name} aria-label="Second">
      <button type="submit" disabled>Submit</button><button type="button">Cancel</button>
    `);
    const cancel = wrapper.querySelectorAll<HTMLButtonElement>('button')[1];

    expect(focusQuestionStartingControl(wrapper, kind, false, cancel)).toBe(true);
    expect(document.activeElement).toHaveAccessibleName('First');
  });

  it('focuses the first stop for a batch ask step', () => {
    const wrapper = wrapperWith(`
      <input aria-label="Answer">
      <button type="submit">Submit</button><button type="button">Cancel</button>
    `);
    const cancel = wrapper.querySelectorAll<HTMLButtonElement>('button')[1];

    expect(focusQuestionStartingControl(wrapper, 'ask', false, cancel)).toBe(true);
    expect(document.activeElement).toHaveAccessibleName('Answer');
  });

  it('focuses the first stop for a batch approve step', () => {
    const wrapper = wrapperWith(`
      <input type="radio" name="deploy" aria-label="Yes">
      <input type="radio" name="deploy" aria-label="No">
      <button type="button">Cancel</button>
    `);
    const cancel = wrapper.querySelector<HTMLButtonElement>('button');

    expect(focusQuestionStartingControl(wrapper, 'approve', false, cancel)).toBe(true);
    expect(document.activeElement).toHaveAccessibleName('Yes');
  });

  it('focuses the enabled advance button for a batch choose step', () => {
    const wrapper = wrapperWith(`
      <input type="radio" name="channel" checked aria-label="stable">
      <input type="radio" name="channel" aria-label="beta">
      <button type="submit">Next</button><button type="button">Cancel</button>
    `);
    const cancel = wrapper.querySelectorAll<HTMLButtonElement>('button')[1];

    expect(focusQuestionStartingControl(wrapper, 'choose', false, cancel)).toBe(true);
    expect(document.activeElement).toHaveTextContent('Next');
  });
});

describe('restoreQuestionFocusAfterExpand', () => {
  it('restores the recorded control only once per expand', () => {
    const wrapper = wrapperWith(`
      <input aria-label="Answer">
      <button type="button">Cancel</button><button type="button">Other</button>
    `);
    const recorded = wrapper.querySelector<HTMLInputElement>('input');
    const other = wrapper.querySelectorAll<HTMLButtonElement>('button')[1];
    const cancel = wrapper.querySelector<HTMLButtonElement>('button');
    const question: PendingQuestionView = { id: 'question-expand-once', tab: 'build', kind: 'ask', question: 'What port?' };
    const expandRestoreFor = { current: question.id };

    restoreQuestionFocusAfterExpand(false, expandRestoreFor, wrapper, recorded, question, undefined, cancel, null);
    expect(document.activeElement).toBe(recorded);

    other.focus();
    restoreQuestionFocusAfterExpand(false, expandRestoreFor, wrapper, recorded, question, undefined, cancel, null);

    expect(document.activeElement).toBe(other);
    expect(expandRestoreFor.current).toBeNull();
  });

  it('does not restore again when a later call reports a different batch step', () => {
    const wrapper = wrapperWith(`
      <input aria-label="Answer">
      <button type="button">Cancel</button><button type="button">Other</button>
    `);
    const recorded = wrapper.querySelector<HTMLInputElement>('input');
    const other = wrapper.querySelectorAll<HTMLButtonElement>('button')[1];
    const cancel = wrapper.querySelector<HTMLButtonElement>('button');
    const question: PendingBatchView = {
      kind: 'batch',
      id: 'batch-expand-once',
      tab: 'release',
      questions: [
        {
          id: 'release', kind: 'choose', question: 'Channel?',
          choices: [{ label: 'stable' }, { label: 'beta' }],
        },
        { id: 'notes', kind: 'ask', question: 'Notes?' },
      ],
    };
    const expandRestoreFor = { current: question.id };

    restoreQuestionFocusAfterExpand(false, expandRestoreFor, wrapper, recorded, question, 0, cancel, null);
    expect(document.activeElement).toBe(recorded);

    other.focus();
    restoreQuestionFocusAfterExpand(false, expandRestoreFor, wrapper, recorded, question, 1, cancel, null);

    expect(document.activeElement).toBe(other);
  });

  it('applies starting focus only once when the recorded control is disabled', () => {
    const wrapper = wrapperWith(`
      <button type="button" disabled>Recorded</button>
      <input aria-label="Answer">
      <button type="button">Cancel</button><button type="button">Other</button>
    `);
    const recorded = wrapper.querySelector<HTMLButtonElement>('button');
    const answer = wrapper.querySelector<HTMLInputElement>('input');
    const other = wrapper.querySelectorAll<HTMLButtonElement>('button')[2];
    const cancel = wrapper.querySelectorAll<HTMLButtonElement>('button')[1];
    const question: PendingQuestionView = { id: 'question-expand-fallback-once', tab: 'build', kind: 'ask', question: 'What port?' };
    const expandRestoreFor = { current: question.id };

    restoreQuestionFocusAfterExpand(false, expandRestoreFor, wrapper, recorded, question, undefined, cancel, null);
    expect(document.activeElement).toBe(answer);

    other.focus();
    restoreQuestionFocusAfterExpand(false, expandRestoreFor, wrapper, recorded, question, undefined, cancel, null);

    expect(document.activeElement).toBe(other);
    expect(expandRestoreFor.current).toBeNull();
  });
});
