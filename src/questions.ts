import type { PendingQuestionView, QuestionKind } from './protocol.js';
import type { PendingBatchDraft, PendingBatchView, QuestionChoice } from './protocol/tab.js';
import type { BatchQuestion } from './shared/question-batch.js';
import { toPendingBatchView, validateBatchAnswer, validateBatchDraft } from './shared/question-batch.js';
import { refusesQuestionAnswer } from './shared/question-choice.js';

export const QUESTION_CANCELLED = 'Question cancelled.';

export type QuestionRequest = {
  tab: string;
  kind: QuestionKind;
  question: string;
  // Approve questions only; never set for `choose` questions.
  options?: string[];
  choices?: QuestionChoice[];
  defaultOption?: string;
  defaultOptions?: string[];
  max?: number;
};

// A batch occupies one queue entry. The caller's per-question ids remain the answer keys; the
// entry's `id` is the server-generated queue id.
export type BatchQuestionRequest = {
  tab: string;
  kind: 'batch';
  questions: BatchQuestion[];
};

export type QuestionAnswer = string | string[] | Record<string, string | string[]>;

function isAnswerRecord(answer: QuestionAnswer): answer is Record<string, string | string[]> {
  return typeof answer === 'object' && !Array.isArray(answer);
}

type QueuedQuestion = (QuestionRequest | BatchQuestionRequest) & {
  id: string;
  resolve: (value: string | string[]) => void;
  cleanup?: () => void;
  draft?: PendingBatchDraft;
};

export type QuestionChangeReason = 'new' | 'draft';

type ChangeCallback = (
  tab: string,
  pending: PendingQuestionView | undefined,
  reason?: QuestionChangeReason,
) => void;

export class Questions {
  private active = new Map<string, QueuedQuestion>();
  private queued = new Map<string, QueuedQuestion[]>();
  private nextId = 1;

  constructor(private onChange: ChangeCallback = () => {}) {}

  register(request: QuestionRequest | BatchQuestionRequest, signal?: AbortSignal, onWithdraw?: () => void): Promise<string | string[]> {
    if (signal?.aborted) return Promise.resolve(QUESTION_CANCELLED);
    return new Promise((resolve) => {
      const entry: QueuedQuestion = { ...request, id: `question-${this.nextId++}`, resolve };
      if (signal) {
        const cancel = () => {
          if (this.cancelEntry(entry)) onWithdraw?.();
        };
        signal.addEventListener('abort', cancel, { once: true });
        entry.cleanup = () => signal.removeEventListener('abort', cancel);
      }
      if (this.active.has(request.tab)) {
        const queue = this.queued.get(request.tab) ?? [];
        queue.push(entry);
        this.queued.set(request.tab, queue);
        return;
      }
      this.activate(entry);
    });
  }

  pendingFor(tab: string): PendingQuestionView | undefined {
    const entry = this.active.get(tab);
    if (!entry || entry.kind === 'batch') return undefined;
    return {
      id: entry.id,
      tab: entry.tab,
      kind: entry.kind,
      question: entry.question,
      options: entry.options,
      choices: entry.choices,
      defaultOption: entry.defaultOption,
      defaultOptions: entry.defaultOptions,
      max: entry.max,
    };
  }

  pendingBatchFor(tab: string): PendingBatchView | undefined {
    const entry = this.active.get(tab);
    if (!entry || entry.kind !== 'batch') return undefined;
    return toPendingBatchView(entry);
  }

  updateDraft(tab: string, id: string, step: number, answers: Record<string, string | string[]>): boolean {
    const entry = this.active.get(tab);
    if (!entry || entry.id !== id || entry.kind !== 'batch') return false;
    if (!validateBatchDraft(entry.questions, step, answers)) return false;
    entry.draft = { step, answers };
    this.onChange(tab, undefined, 'draft');
    return true;
  }

  answer(tab: string, id: string, answer: QuestionAnswer | null): boolean {
    const entry = this.active.get(tab);
    if (!entry || entry.id !== id) return false;
    if (answer === null) {
      this.finish(entry, QUESTION_CANCELLED);
      return true;
    }
    if (entry.kind === 'batch') {
      if (!isAnswerRecord(answer) || !validateBatchAnswer(entry.questions, answer)) return false;
      this.finish(entry, answer);
      return true;
    }
    if (isAnswerRecord(answer)) return false;
    if (
      refusesQuestionAnswer(entry.kind, entry.options, entry.choices ?? [], entry.max, answer)
    ) {
      return false;
    }
    this.finish(entry, answer);
    return true;
  }

  cancelTab(tab: string): void {
    const queue = this.queued.get(tab) ?? [];
    this.queued.delete(tab);
    for (const entry of queue) {
      entry.cleanup?.();
      entry.resolve(QUESTION_CANCELLED);
    }
    const entry = this.active.get(tab);
    if (entry) this.finish(entry, QUESTION_CANCELLED);
  }

  closeTab(tab: string): void { this.cancelTab(tab); }

  closeAll(): void {
    const tabs = new Set([...this.active.keys(), ...this.queued.keys()]);
    for (const tab of tabs) this.cancelTab(tab);
  }

  dispose(): void {
    this.closeAll();
  }

  private activate(entry: QueuedQuestion): void {
    this.active.set(entry.tab, entry);
    this.onChange(entry.tab, this.pendingFor(entry.tab), 'new');
  }

  private cancelEntry(entry: QueuedQuestion): boolean {
    if (this.active.get(entry.tab) === entry) {
      this.finish(entry, QUESTION_CANCELLED);
      return true;
    }
    const queue = this.queued.get(entry.tab);
    const index = queue?.indexOf(entry) ?? -1;
    if (!queue || index < 0) return false;
    queue.splice(index, 1);
    if (queue.length === 0) this.queued.delete(entry.tab);
    entry.cleanup?.();
    entry.resolve(QUESTION_CANCELLED);
    return true;
  }

  private finish(entry: QueuedQuestion, value: QuestionAnswer): void {
    if (this.active.get(entry.tab) !== entry) return;
    this.active.delete(entry.tab);
    entry.cleanup?.();
    entry.resolve(value as string | string[]);
    this.onChange(entry.tab, undefined);
    const next = this.queued.get(entry.tab)?.shift();
    if (!next) {
      this.queued.delete(entry.tab);
      return;
    }
    this.activate(next);
  }
}
