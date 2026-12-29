import { describe, expect, it } from 'vitest';
import { validateTabValue } from './tab-value.js';
import type { TabPluginActivation } from './api/index.js';

describe('validateTabValue', () => {
  const activation = { isPayload: () => true } as TabPluginActivation;

  it('refuses an empty title, which the tab strip would draw as nothing', () => {
    expect(() => validateTabValue(activation, { title: '  ', payload: {} })).toThrow('empty tab title');
  });

  it('leaves the title alone when there is none, because an update may omit it', () => {
    expect(() => validateTabValue(activation, { payload: {} })).not.toThrow();
  });

  it('refuses a payload the plugin own guard rejects', () => {
    expect(() => validateTabValue({ isPayload: () => false } as TabPluginActivation, { payload: {} }))
      .toThrow('invalid tab payload');
  });

  it('refuses a payload with a property whose value is undefined', () => {
    // No guard notices this one: the property is present and typed, and only the JSON walk sees that
    // sending it would drop the key on the floor.
    expect(() => validateTabValue(activation, { payload: { root: undefined } })).toThrow('invalid tab payload');
  });
});
