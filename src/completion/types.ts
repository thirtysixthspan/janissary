import type { CompletionPolicy } from './command-policy.js';
import type { FilesCompletions } from './files.js';
import type { DirectoryReader } from './fs.js';
import type { MonitorCompletions } from './handlers.js';
import type { SystemScheduleCompletions } from './system-schedule.js';

export type CompletionResult = {
  newInput: string;
  newCursor: number;
  matches: string[];
};

export type CompletionCursor = {
  before: string;
  after: string;
  tokenStart: number;
  token: string;
  preceding: string[];
  command: string;
  argumentIndex: number;
};

export type CompletionSources = {
  labels?: string[];
  connections?: string[];
  monitor?: MonitorCompletions;
  systemSchedule?: SystemScheduleCompletions;
  files?: FilesCompletions;
  modelsFor?: (harness: string) => string[];
  policy?: CompletionPolicy;
  fileReadRoot?: string;
  hostNames?: () => string[];
  readDirectory?: DirectoryReader;
};
