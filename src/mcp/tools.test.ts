import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { questionInputSchema, TOOLS } from './tools.js';

describe('question tool contract', () => {
  it('advertises the JANISSARY_TAB source in the tool description', () => {
    expect(TOOLS[0]?.description).toContain('JANISSARY_TAB');
  });

  it('describes the tab property with its environment source in the advertised JSON schema', () => {
    const schema = z.toJSONSchema(questionInputSchema) as {
      properties: { tab: { description?: string } };
    };
    expect(schema.properties.tab.description).toContain('JANISSARY_TAB');
  });

  it('still requires a string tab and accepts a valid call', () => {
    expect(questionInputSchema.safeParse({ kind: 'ask', question: 'Which port?' }).success).toBe(false);
    expect(questionInputSchema.parse({ tab: 'build', kind: 'ask', question: 'Which port?' })).toEqual({
      tab: 'build',
      kind: 'ask',
      question: 'Which port?',
    });
  });
});
