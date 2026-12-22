import type { ValidationErrors } from '@angular/forms';

/** A routed screen with a form implements this so the unsaved-changes guard can ask before leaving. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export const LEAVE_QUESTION = 'You have unsaved changes. Leave this page and discard them?';

/**
 * The single error line under a field. Screen messages win, then a message string from the
 * validator itself, then standard wording. Validator keys are never shown.
 */
export function fieldError(
  errors: ValidationErrors | null | undefined,
  label: string,
  shown = true,
  messages: Record<string, string> = {},
): string | null {
  if (!errors || !shown) return null;
  const [key, value] = Object.entries(errors)[0] ?? [];
  if (!key) return null;
  if (messages[key]) return messages[key];
  if (typeof value === 'string' && value.trim()) return value;
  const name = label.toLocaleLowerCase();
  const length = (value as { requiredLength?: number } | undefined)?.requiredLength;
  switch (key) {
    case 'required':
      return `Enter ${name}`;
    case 'maxlength':
      return `Use ${length} characters or fewer`;
    case 'minlength':
      return `Use at least ${length} characters`;
    case 'email':
      return 'Enter a valid email address';
    case 'pattern':
      return `Check the format of ${name}`;
    default:
      return `Check ${name}`;
  }
}

/** Whether navigation may continue; `ask` is called only when there is something to lose. */
export function leaveAllowed(
  screen: Partial<HasUnsavedChanges> | null | undefined,
  ask: (question: string) => boolean,
): boolean {
  if (!screen?.hasUnsavedChanges?.()) return true;
  return ask(LEAVE_QUESTION);
}
