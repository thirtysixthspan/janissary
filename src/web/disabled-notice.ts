import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';

export function reportProviderDisabled(
  managers: Managers,
  label: string,
  subject = 'Web',
): (name: string, reason: string) => void {
  return (name, reason) => {
    notify(managers, 'plugin-failure', label, `${subject} provider "${name}" disabled: ${reason}.`);
  };
}
