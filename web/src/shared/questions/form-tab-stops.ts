const CONTROL_SELECTOR = [
  'input:not([type="hidden"]):not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'button:not(:disabled)',
].join(', ');

export function formTabStops(form: HTMLElement): HTMLElement[] {
  const checkedGroups = new Set(
    [...form.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
      .filter((radio) => radio.checked && radio.name !== '')
      .map((radio) => radio.name),
  );
  return [...form.querySelectorAll<HTMLElement>(CONTROL_SELECTOR)]
    .filter((control) => control.tabIndex >= 0 && !isShadowedRadio(control, checkedGroups));
}

function isShadowedRadio(control: HTMLElement, checkedGroups: ReadonlySet<string>): boolean {
  return control instanceof HTMLInputElement
    && control.type === 'radio'
    && checkedGroups.has(control.name)
    && !control.checked;
}
