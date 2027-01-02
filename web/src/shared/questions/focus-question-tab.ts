import type { PendingBatchView, PendingQuestionView } from '@shared/protocol';
import { seedStepIndex } from './batch-steps';
import { formTabStops } from './form-tab-stops';

export function focusQuestionTab(label: string): boolean {
  for (const body of document.querySelectorAll<HTMLElement>('[data-tab-label]')) {
    if (body.dataset.tabLabel !== label) continue;
    if (isHiddenBody(body)) continue;
    if (focusInBody(body)) return true;
  }
  return false;
}

export function focusQuestionStartingControl(
  wrapper: HTMLElement,
  effectiveKind: string | undefined,
  isSingleApprove: boolean,
  cancel: HTMLElement | null | undefined,
): boolean {
  if (isSingleApprove && cancel && !isDisabled(cancel)) {
    cancel.focus();
    return true;
  }
  const stops = formTabStops(wrapper);
  const submit = (effectiveKind === 'choose' || effectiveKind === 'pick')
    ? stops.find((stop) => stop instanceof HTMLButtonElement && stop.type === 'submit' && !stop.disabled)
    : undefined;
  const target = submit ?? stops[0];
  if (!target) return false;
  target.focus();
  return true;
}

function focusInBody(body: HTMLElement): boolean {
  const textareas = [...body.querySelectorAll<HTMLTextAreaElement>('textarea')]
    .filter((candidate) => isUsableCandidate(candidate));
  const commandBar = textareas.find((candidate) => candidate.closest('[data-command-bar]'));
  const textArea = commandBar ?? textareas[0];
  if (textArea) {
    textArea.focus();
    return true;
  }
  const candidate = [...body.querySelectorAll<HTMLElement>('*')]
    .find((element) => element.tabIndex >= 0 && isUsableCandidate(element));
  if (!candidate) return false;
  candidate.focus();
  return true;
}

function isUsableCandidate(element: HTMLElement): boolean {
  return !isDisabled(element) && !element.closest('.question-panel');
}

export function collapseQuestionPanel(
  tab: string,
  collapseButton: HTMLElement | null,
  collapse: () => void,
): void {
  if (!focusQuestionTab(tab)) collapseButton?.focus();
  collapse();
}

export function focusQuestionPanelCancel(
  collapsed: boolean,
  cancel: HTMLElement | null,
  collapseButton: HTMLElement | null,
): void {
  if (collapsed) collapseButton?.focus();
  else cancel?.focus();
}

export function recordFocusedQuestionControl(
  target: EventTarget | null,
  recorded: { current: HTMLElement | null },
): void {
  if (target instanceof HTMLElement) recorded.current = target;
}

export function restoreQuestionFocusAfterExpand(
  collapsed: boolean,
  expandRestoreFor: { current: string | null },
  wrapper: HTMLElement | null,
  recorded: HTMLElement | null,
  question: PendingQuestionView | PendingBatchView | undefined,
  reportedBatchStep: number | undefined,
  cancel: HTMLElement | null,
  collapseButton: HTMLElement | null,
): void {
  if (collapsed || !question || expandRestoreFor.current !== question.id) return;
  expandRestoreFor.current = null;
  if (wrapper && recorded && wrapper.contains(recorded) && !isDisabled(recorded)) {
    recorded.focus();
    return;
  }
  const effectiveKind = question.kind === 'batch'
    ? question.questions[reportedBatchStep ?? seedStepIndex(question)]?.kind
    : question.kind;
  if (wrapper && focusQuestionStartingControl(wrapper, effectiveKind, question.kind === 'approve', cancel)) return;
  collapseButton?.focus();
}

function isDisabled(element: HTMLElement): boolean {
  return 'disabled' in element && (element as HTMLElement & { disabled?: boolean }).disabled === true;
}

function isHiddenBody(body: HTMLElement): boolean {
  if (body.hasAttribute('inert') || body.inert) return true;
  return body.style.display === 'none' || globalThis.getComputedStyle(body).display === 'none';
}
