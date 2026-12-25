import { Injector, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { SearchField } from './search-field';

class Bound extends SearchField {
  readonly view = { hasText: this.hasText };
  type(text: string) {
    this.typed({ target: { value: text } } as unknown as Event);
  }
  empty() {
    this.clear();
  }
  esc() {
    const event = { stopPropagation: vi.fn() } as unknown as Event;
    this.escape(event);
    return event;
  }
}

describe('SearchField', () => {
  it('holds the typed text, offers clear once there is text and clears it', () => {
    const field = runInInjectionContext(Injector.create({ providers: [] }), () => new Bound());
    expect(field.view.hasText()).toBe(false);
    field.type('Asha');
    expect(field.value()).toBe('Asha');
    expect(field.view.hasText()).toBe(true);
    field.empty();
    expect(field.value()).toBe('');
  });

  it('lets Escape through to a drawer only when the field is already empty', () => {
    const field = runInInjectionContext(Injector.create({ providers: [] }), () => new Bound());
    field.type('Asha');
    expect(field.esc().stopPropagation).toHaveBeenCalled();
    expect(field.value()).toBe('');
    expect(field.esc().stopPropagation).not.toHaveBeenCalled();
  });
});
