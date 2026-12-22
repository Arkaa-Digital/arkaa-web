import type { CanDeactivateFn } from '@angular/router';
import { type HasUnsavedChanges, leaveAllowed } from './form-rules';

/** Route guard: `canDeactivate: [unsavedChangesGuard]` on any screen that implements HasUnsavedChanges. */
export const unsavedChangesGuard: CanDeactivateFn<Partial<HasUnsavedChanges>> = (screen) =>
  leaveAllowed(screen, (question) => window.confirm(question));
