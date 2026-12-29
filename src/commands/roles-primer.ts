import { commandExample } from '../acp/command/example.js';

export const ROLES_PRIMER = [
  'You can list the roles in effect with the roles list command.',
  'Write it as one line with no arguments: roles list',
  'The result is one JSON object with a `roles` array. Each role has its `name`, `description`, enabled `models`, and granted `commands`.',
  'The result arrives as your next message. When the task is done, reply with the final answer and NO trailing command.',
  'Example:',
  commandExample('roles list'),
].join('\n');
