import { Injector, runInInjectionContext } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SearchField } from './search-field';

class Bound extends SearchField {
  readonly view = { hasText: this.hasText };
  type(text: string) {
    this.typed({ target: { value: text } } as unknown as Event);
  }
  empty() {
    this.clear();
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
});
