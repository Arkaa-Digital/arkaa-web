/**
 * Save and Deactivate flows of the CRUD template (standard 04 §6, build documents §3.4), free of
 * any screen so each list page reports server problems the same way. Errors are read by shape
 * (`kind`, `message`, `fieldErrors`, as `AppError` carries them), so this library stays free of
 * the HTTP layer.
 */

export type SaveOutcome<T> =
  | { status: 'saved'; record: T }
  /** Field messages keyed by form control name; `message` is the form-level text. */
  | { status: 'invalid'; fields: Record<string, string>; message: string }
  /** Someone else changed the record: the drawer keeps the input and offers Reload. */
  | { status: 'conflict'; message: string }
  | { status: 'failed'; message: string };

export interface RecordToasts {
  show(tone: 'success' | 'error', text: string, options?: { undo?: () => void }): unknown;
}

const SAVE_FAILED = 'The record could not be saved. Try again.';
const RELOAD = 'Reload to see the changes.';

interface ServerProblem {
  kind: string;
  message: string;
  fieldErrors?: readonly { field: string; message: string }[];
}

function problem(error: unknown): ServerProblem | null {
  if (typeof error !== 'object' || error === null) return null;
  const { kind, message } = error as Record<string, unknown>;
  // Only typed service problems carry text safe to show; anything else is a programming error.
  return typeof kind === 'string' && typeof message === 'string' && message.trim()
    ? (error as ServerProblem)
    : null;
}

/** Field name of a server field error: "name" or a JSON pointer "/address/pin" (last part). */
function fieldName(field: string): string {
  const parts = field.split('/').filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

/** Runs a create or update call and turns its result into what the drawer shows. */
export async function saveOutcome<T>(save: () => Promise<T>): Promise<SaveOutcome<T>> {
  try {
    return { status: 'saved', record: await save() };
  } catch (error) {
    const known = problem(error);
    if (!known) return { status: 'failed', message: SAVE_FAILED };
    if (known.kind === 'validation') {
      const fields: Record<string, string> = {};
      for (const entry of known.fieldErrors ?? []) {
        const name = fieldName(entry.field);
        if (name && !(name in fields)) fields[name] = entry.message;
      }
      return { status: 'invalid', fields, message: known.message };
    }
    if (known.kind === 'conflict') {
      return { status: 'conflict', message: `${known.message.trim()} ${RELOAD}` };
    }
    return { status: 'failed', message: known.message };
  }
}

/**
 * What the drawer does after a successful save: "Save and add another" on Add clears the form
 * and returns focus to the first field; every other save closes the drawer.
 */
export function afterSave(mode: 'add' | 'edit', andAnother: boolean): 'close' | 'clear' {
  return mode === 'add' && andAnother ? 'clear' : 'close';
}

export interface DeactivateRequest<T> {
  record: T;
  /** The record's name as the user knows it, for example "Ward 3B". */
  label: string;
  deactivate: (record: T) => Promise<unknown>;
  reactivate: (record: T) => Promise<unknown>;
  toasts: RecordToasts;
  /** Called after each change so the screen refreshes its rows. */
  reloaded?: () => void;
}

/**
 * Deactivates a record after the screen's confirmation dialog and shows a success toast whose
 * Undo (8 s, kept by `Toasts`) reactivates it. A failure shows the service's message and offers
 * no Undo; a failed Undo says so and leaves the record deactivated.
 */
export async function deactivateWithUndo<T>(request: DeactivateRequest<T>): Promise<boolean> {
  const { record, label, toasts } = request;
  try {
    await request.deactivate(record);
  } catch (error) {
    toasts.show(
      'error',
      problem(error)?.message ?? `${label} could not be deactivated. Try again.`,
    );
    return false;
  }
  request.reloaded?.();
  toasts.show('success', `${label} deactivated`, {
    undo: () => {
      request.reactivate(record).then(
        () => {
          request.reloaded?.();
          toasts.show('success', `${label} is active again`);
        },
        () => toasts.show('error', `${label} could not be made active again. Try Reactivate.`),
      );
    },
  });
  return true;
}
