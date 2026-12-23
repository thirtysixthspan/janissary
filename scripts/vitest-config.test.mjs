import { describe, expect, it } from 'vitest';
import config from '../vitest.config.ts';

describe('vitest project configuration', () => {
  it.each(['server', 'client'])('requires every %s test to run an assertion', (name) => {
    const project = config.test.projects.find((entry) => entry.test.name === name);
    expect(project).toBeDefined();
    expect(project.test.expect).toEqual({ requireAssertions: true });
  });
});
