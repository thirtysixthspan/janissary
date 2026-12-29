import { describe, expect, it } from 'vitest';
import { ROLES_PRIMER } from './roles-primer.js';

describe('roles primer', () => {
  it('ends with the fenced roles list example', () => {
    expect(ROLES_PRIMER.split('\n').slice(-3)).toEqual(['```janissary', 'roles list', '```']);
  });
});
