import { errorFirstLine } from './error-text.js';

type ErrorReporter = (error: unknown) => void | Promise<void>;

function reportToStderr(error: unknown): void {
  try {
    process.stderr.write(`background task failed: ${errorFirstLine(error)}\n`);
  } catch {
    // A failed diagnostic must not create another rejection.
  }
}

export function settleInBackground(task: Promise<unknown>, onError: ErrorReporter = reportToStderr): void {
  void task.catch(async (error: unknown) => {
    try {
      await onError(error);
    } catch (reportError) {
      reportToStderr(error);
      reportToStderr(reportError);
    }
  });
}
