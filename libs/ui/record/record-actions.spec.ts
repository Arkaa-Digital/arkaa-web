import { describe, expect, it, vi } from 'vitest';

import { type RecordToasts, afterSave, deactivateWithUndo, saveOutcome } from './record-actions';

function toasts() {
  const shown: { tone: string; text: string; undo?: () => void }[] = [];
  const port: RecordToasts = {
    show: (tone, text, options) => {
      shown.push({ tone, text, ...(options?.undo ? { undo: options.undo } : {}) });
    },
  };
  return { port, shown };
}

describe('saveOutcome', () => {
  it('returns the saved record', async () => {
    await expect(saveOutcome(() => Promise.resolve({ id: 'w1' }))).resolves.toEqual({
      status: 'saved',
      record: { id: 'w1' },
    });
  });

  it('maps server field errors to the form fields, first message per field', async () => {
    const error = {
      kind: 'validation',
      message: 'Check the highlighted fields.',
      fieldErrors: [
        { field: 'name', message: 'Name is already in use.' },
        { field: '/beds', message: 'Enter 1 to 500.' },
        { field: 'name', message: 'Second message.' },
      ],
    };
    await expect(saveOutcome(() => Promise.reject(error))).resolves.toEqual({
      status: 'invalid',
      fields: { name: 'Name is already in use.', beds: 'Enter 1 to 500.' },
      message: 'Check the highlighted fields.',
    });
  });

  it('offers Reload when someone else changed the record', async () => {
    const error = { kind: 'conflict', message: 'This record was updated by Asha at 10:15.' };
    await expect(saveOutcome(() => Promise.reject(error))).resolves.toEqual({
      status: 'conflict',
      message: 'This record was updated by Asha at 10:15. Reload to see the changes.',
    });
  });

  it('keeps other failures as one safe message and never shows raw text', async () => {
    await expect(
      saveOutcome(() => Promise.reject({ kind: 'server', message: 'Reference: 4f2a' })),
    ).resolves.toEqual({ status: 'failed', message: 'Reference: 4f2a' });
    await expect(
      saveOutcome(() => Promise.reject(new TypeError('x is undefined'))),
    ).resolves.toEqual({ status: 'failed', message: 'The record could not be saved. Try again.' });
  });

  it('treats a validation error without field errors as a form message', async () => {
    await expect(
      saveOutcome(() => Promise.reject({ kind: 'validation', message: 'Bed count is locked.' })),
    ).resolves.toEqual({ status: 'invalid', fields: {}, message: 'Bed count is locked.' });
  });
});

describe('afterSave', () => {
  it('closes after Save and clears the form after Save and add another (AC 4)', () => {
    expect(afterSave('add', false)).toBe('close');
    expect(afterSave('add', true)).toBe('clear');
    expect(afterSave('edit', true)).toBe('close');
  });
});

describe('deactivateWithUndo', () => {
  const record = { id: 'w1', name: 'Ward 3B' };

  it('deactivates, then Undo within the window reactivates once (AC 5)', async () => {
    const { port, shown } = toasts();
    const deactivate = vi.fn(() => Promise.resolve());
    const reactivate = vi.fn(() => Promise.resolve());
    const reloaded = vi.fn();
    await expect(
      deactivateWithUndo({
        record,
        label: record.name,
        deactivate,
        reactivate,
        toasts: port,
        reloaded,
      }),
    ).resolves.toBe(true);
    expect(deactivate).toHaveBeenCalledWith(record);
    expect(shown[0]).toMatchObject({ tone: 'success', text: 'Ward 3B deactivated' });
    shown[0]?.undo?.();
    await vi.waitFor(() => expect(reloaded).toHaveBeenCalledTimes(2));
    expect(reactivate).toHaveBeenCalledWith(record);
    expect(shown[1]).toMatchObject({ tone: 'success', text: 'Ward 3B is active again' });
  });

  it('shows an error and offers no Undo when deactivation fails', async () => {
    const { port, shown } = toasts();
    const reactivate = vi.fn();
    await expect(
      deactivateWithUndo({
        record,
        label: record.name,
        deactivate: () => Promise.reject({ kind: 'conflict', message: 'In use by 3 beds.' }),
        reactivate,
        toasts: port,
      }),
    ).resolves.toBe(false);
    expect(shown).toEqual([{ tone: 'error', text: 'In use by 3 beds.' }]);
    expect(reactivate).not.toHaveBeenCalled();
  });

  it('reports a failed Undo and leaves the record deactivated', async () => {
    const { port, shown } = toasts();
    await deactivateWithUndo({
      record,
      label: record.name,
      deactivate: () => Promise.resolve(),
      reactivate: () => Promise.reject(new Error('down')),
      toasts: port,
    });
    shown[0]?.undo?.();
    await vi.waitFor(() =>
      expect(shown[1]).toEqual({
        tone: 'error',
        text: 'Ward 3B could not be made active again. Try Reactivate.',
      }),
    );
  });
});
