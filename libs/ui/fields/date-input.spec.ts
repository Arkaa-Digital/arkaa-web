import { Injector, runInInjectionContext } from '@angular/core';
import { FormControl } from '@angular/forms';
import { describe, expect, it, vi } from 'vitest';
import { DateInput, caretAfterDigits } from './date-input';

/** Exposes the protected state and handlers; the text input is a plain stand-in. */
class Bound extends DateInput {
  readonly state = { shown: this.shown, value: this.value, open: this.open, focused: this.focused };
  type(text: string) {
    const element = {
      value: text,
      selectionStart: text.length,
      setSelectionRange: vi.fn(),
    } as unknown as HTMLInputElement;
    this.typed(element);
    return element;
  }
  choose(iso: string) {
    this.pick(iso);
  }
  show() {
    this.openCalendar();
  }
  key(key: string) {
    this.gridKey({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent);
  }
  month(step: number) {
    this.moveMonth(step);
  }
}

function dateInput() {
  const input = runInInjectionContext(Injector.create({ providers: [] }), () => new Bound());
  Object.defineProperty(input, 'textInput', {
    value: () => ({ nativeElement: { focus: vi.fn() } }),
  });
  return input;
}

describe('DateInput', () => {
  it('turns typed digits into DD-MM-YYYY and reports the ISO date', () => {
    const date = dateInput();
    const changed = vi.fn();
    date.registerOnChange(changed);
    const element = date.type('05122026');
    expect(element.value).toBe('05-12-2026');
    expect(date.state.shown()).toBe('05-12-2026');
    expect(changed).toHaveBeenLastCalledWith('2026-12-05');
    expect(date.validate(new FormControl())).toBeNull();
  });

  it('reports an incomplete or impossible date as an error and holds no value', () => {
    const date = dateInput();
    const changed = vi.fn();
    date.registerOnChange(changed);
    date.type('3102');
    expect(changed).toHaveBeenLastCalledWith(null);
    expect(date.validate(new FormControl())).toEqual({ date: 'Enter a real date as DD-MM-YYYY' });
    date.type('31022026');
    expect(changed).toHaveBeenLastCalledWith(null);
    date.type('');
    expect(date.validate(new FormControl())).toBeNull();
  });

  it('shows a written ISO value and ignores anything else', () => {
    const date = dateInput();
    date.writeValue('2026-12-05');
    expect(date.state.shown()).toBe('05-12-2026');
    date.writeValue('not a date');
    expect(date.state.shown()).toBe('');
    expect(date.state.value()).toBeNull();
  });

  it('opens the calendar on the chosen day, moves with the keyboard and picks a day', () => {
    const date = dateInput();
    const changed = vi.fn();
    const touched = vi.fn();
    date.registerOnChange(changed);
    date.registerOnTouched(touched);
    date.writeValue('2026-12-31');
    date.show();
    expect(date.state.open()).toBe(true);
    expect(date.state.focused()).toBe('2026-12-31');
    date.key('ArrowRight');
    expect(date.state.focused()).toBe('2027-01-01');
    date.key('ArrowUp');
    expect(date.state.focused()).toBe('2026-12-25');
    date.key('PageUp');
    expect(date.state.focused()).toBe('2026-11-25');
    date.month(3);
    expect(date.state.focused()).toBe('2027-02-25');
    date.choose('2027-02-25');
    expect(date.state.open()).toBe(false);
    expect(date.state.shown()).toBe('25-02-2027');
    expect(changed).toHaveBeenLastCalledWith('2027-02-25');
    expect(touched).toHaveBeenCalled();
  });

  it('keeps the day within a shorter month', () => {
    const date = dateInput();
    date.writeValue('2027-01-31');
    date.show();
    date.month(1);
    expect(date.state.focused()).toBe('2027-02-28');
  });

  it('does not open while disabled', () => {
    const date = dateInput();
    date.setDisabledState(true);
    date.show();
    expect(date.state.open()).toBe(false);
  });
});

describe('caretAfterDigits', () => {
  it('places the caret after the given digit, skipping separators', () => {
    expect(caretAfterDigits('05-12-2026', 0)).toBe(0);
    expect(caretAfterDigits('05-12-2026', 2)).toBe(2);
    expect(caretAfterDigits('05-12-2026', 3)).toBe(4);
    expect(caretAfterDigits('05-12', 9)).toBe(5);
  });
});
