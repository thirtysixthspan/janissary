import { beforeEach, describe, expect, it } from 'vitest';
import { formTabStops } from './form-tab-stops';

beforeEach(() => {
  document.body.replaceChildren();
});

function buildForm(markup: string): HTMLFormElement {
  const form = document.createElement('form');
  form.innerHTML = markup;
  document.body.append(form);
  return form;
}

function stopIds(form: HTMLElement): string[] {
  return formTabStops(form).map((stop) => stop.id);
}

describe('formTabStops', () => {
  it('returns enabled buttons and inputs in document order, skipping disabled, hidden, and negative-tabindex controls', () => {
    const form = buildForm(`
      <input id="text" />
      <input id="hidden" type="hidden" />
      <button id="disabled" type="button" disabled></button>
      <button id="skipped" type="button" tabindex="-1"></button>
      <select id="select"></select>
      <textarea id="area"></textarea>
      <button id="last" type="submit"></button>
    `);

    expect(stopIds(form)).toStrictEqual(['text', 'select', 'area', 'last']);
  });

  it('skips controls inside a disabled fieldset', () => {
    const form = buildForm(`
      <input id="first" />
      <fieldset disabled><input id="inside" /><button id="inside-button" type="button"></button></fieldset>
      <button id="last" type="button"></button>
    `);

    expect(stopIds(form)).toStrictEqual(['first', 'last']);
  });

  it('keeps only the checked radio of a named group that has one', () => {
    const form = buildForm(`
      <input id="a" type="radio" name="group" />
      <input id="b" type="radio" name="group" checked />
      <input id="c" type="radio" name="group" />
      <button id="next" type="button"></button>
    `);

    expect(stopIds(form)).toStrictEqual(['b', 'next']);
  });

  it('keeps every radio of a named group that has no checked radio', () => {
    const form = buildForm(`
      <input id="a" type="radio" name="group" />
      <input id="b" type="radio" name="group" />
      <button id="next" type="button"></button>
    `);

    expect(stopIds(form)).toStrictEqual(['a', 'b', 'next']);
  });

  it('keeps every unnamed radio', () => {
    const form = buildForm(`
      <input id="a" type="radio" />
      <input id="b" type="radio" />
    `);

    expect(stopIds(form)).toStrictEqual(['a', 'b']);
  });

  it('drops the other radios of a group whose checked member is disabled', () => {
    const form = buildForm(`
      <input id="a" type="radio" name="group" checked disabled />
      <input id="b" type="radio" name="group" />
      <button id="next" type="button"></button>
    `);

    expect(stopIds(form)).toStrictEqual(['next']);
  });
});
