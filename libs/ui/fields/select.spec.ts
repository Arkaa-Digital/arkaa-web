import { Injector, input, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './select';
import type { SelectOption } from './select-options';

const key = (k: string, extra: Partial<KeyboardEvent> = {}) =>
  ({ key: k, preventDefault: vi.fn(), ...extra }) as unknown as KeyboardEvent;

const departments: SelectOption[] = Array.from({ length: 40 }, (_, i) => ({
  value: `d${i}`,
  label: i === 7 ? 'Cardiology' : i === 3 ? 'Cardiac surgery' : `Department ${i}`,
}));
const genders: SelectOption[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'unknown', label: 'Not known', disabled: true },
  { value: 'other', label: 'Other' },
];

function select(options: SelectOption[], multiple = false) {
  class Bound extends Select {
    override readonly options = input<readonly SelectOption[]>(options);
    override readonly multiple = input(multiple);
    readonly state = {
      open: this.open,
      query: this.query,
      active: this.active,
      shown: this.shown,
      chosen: this.chosen,
      searchable: this.searchable,
    };
    press(k: string, extra: Partial<KeyboardEvent> = {}) {
      this.triggerKey(key(k, extra));
    }
    type(text: string) {
      this.search({ target: { value: text } } as unknown as Event);
    }
    click() {
      this.toggle();
    }
  }
  const bound = runInInjectionContext(Injector.create({ providers: [] }), () => new Bound());
  Object.defineProperty(bound, 'trigger', {
    value: () => ({
      nativeElement: { focus: vi.fn(), getBoundingClientRect: () => ({ width: 240 }) },
    }),
  });
  const changed = vi.fn();
  bound.registerOnChange(changed);
  return { bound, changed };
}

describe('Select', () => {
  it('offers a search box above ten options and filters as the user types', () => {
    const { bound, changed } = select(departments);
    expect(bound.state.searchable()).toBe(true);
    bound.press('c');
    expect(bound.state.open()).toBe(true);
    expect(bound.state.query()).toBe('c');
    bound.type('car');
    expect(bound.state.shown().map((o) => o.label)).toEqual(['Cardiac surgery', 'Cardiology']);
    expect(bound.state.active()).toBe(0);
    bound.press('ArrowDown');
    bound.press('Enter');
    expect(changed).toHaveBeenLastCalledWith('d7');
    expect(bound.state.open()).toBe(false);
    expect(bound.state.chosen().map((o) => o.label)).toEqual(['Cardiology']);
  });

  it('opens on the chosen option, skips disabled ones and jumps by first letter', () => {
    const { bound, changed } = select(genders);
    expect(bound.state.searchable()).toBe(false);
    bound.writeValue('male');
    bound.press('ArrowDown');
    expect(bound.state.active()).toBe(1);
    bound.press('ArrowDown');
    expect(bound.state.active()).toBe(3);
    bound.press('f');
    expect(bound.state.active()).toBe(0);
    bound.press(' ');
    expect(changed).toHaveBeenLastCalledWith('female');
  });

  it('opens with a typed letter on the matching option', () => {
    const { bound } = select(genders);
    bound.press('o');
    expect(bound.state.open()).toBe(true);
    expect(bound.state.active()).toBe(3);
    bound.press('Escape');
    expect(bound.state.open()).toBe(false);
  });

  it('toggles choices of a multi-select and removes the last with Backspace', () => {
    const { bound, changed } = select(genders, true);
    bound.click();
    bound.press('Enter');
    bound.press('ArrowDown');
    bound.press('Enter');
    expect(changed).toHaveBeenLastCalledWith(['female', 'male']);
    expect(bound.state.open()).toBe(true);
    bound.press('Escape');
    bound.press('Backspace');
    expect(changed).toHaveBeenLastCalledWith(['female']);
  });

  it('shows nothing for an unknown value and does not open while disabled', () => {
    const { bound } = select(genders);
    bound.writeValue('nobody');
    expect(bound.state.chosen()).toEqual([]);
    bound.setDisabledState(true);
    bound.click();
    expect(bound.state.open()).toBe(false);
  });
});
