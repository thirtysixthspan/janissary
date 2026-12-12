import { brokenRelativeLink } from './rules/broken-relative-link.js';
import type { Rule } from './rule.js';

export const ruleRegistry: Record<string, Rule> = {
  'broken-relative-link': brokenRelativeLink,
};
