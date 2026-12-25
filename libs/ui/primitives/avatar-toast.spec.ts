import { describe, expect, it } from 'vitest';
import { initials } from './avatar-initials';
import { ToastQueue } from './toast-queue';

describe('avatar initials', () => {
  it('takes the first letters of the first and last words', () => {
    expect(initials('Asha Rao')).toBe('AR');
    expect(initials('  meera  k  nair ')).toBe('MN');
    expect(initials('asha')).toBe('A');
  });

  it('handles empty names and non-Latin scripts', () => {
    expect(initials('')).toBe('?');
    expect(initials(null)).toBe('?');
    expect(initials('अनिल कुमार')).toBe('अक');
  });
});

describe('toast queue', () => {
  it('keeps the newest toasts up to the limit', () => {
    const queue = new ToastQueue(2);
    queue.push('success', 'Saved');
    queue.push('info', 'Synced');
    queue.push('warning', 'Slow network');
    expect(queue.items.map((toast) => toast.text)).toEqual(['Synced', 'Slow network']);
  });

  it('dismisses a toast by id', () => {
    const queue = new ToastQueue();
    const saved = queue.push('success', 'Saved');
    queue.push('error', 'Could not save');
    queue.dismiss(saved.id);
    expect(queue.items.map((toast) => toast.tone)).toEqual(['error']);
  });

  it('keeps errors until dismissed; success 4 s, warning 6 s, an Undo toast 8 s', () => {
    expect(ToastQueue.timeout('error')).toBeNull();
    expect(ToastQueue.timeout('error', true)).toBeNull();
    expect(ToastQueue.timeout('success')).toBe(4000);
    expect(ToastQueue.timeout('info')).toBe(4000);
    expect(ToastQueue.timeout('warning')).toBe(6000);
    expect(ToastQueue.timeout('success', true)).toBe(8000);
  });
});
