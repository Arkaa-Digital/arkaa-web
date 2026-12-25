import { Injector, type InputSignal, runInInjectionContext, signal } from '@angular/core';
import type { DisplayPreferences } from '@arkaa/ui';
import { describe, expect, it } from 'vitest';
import { PreferencesDialog } from './preferences-dialog';

const COMPACT: DisplayPreferences = {
  density: 'compact',
  textSize: 'default',
  reducedMotion: 'system',
};

let given = { value: COMPACT, defaults: COMPACT };

/** Inputs as the layout binds them. */
function bound(prefs: DisplayPreferences) {
  return signal(prefs).asReadonly() as unknown as InputSignal<DisplayPreferences>;
}

class Probe extends PreferencesDialog {
  override readonly value = bound(given.value);
  override readonly defaults = bound(given.defaults);
  readonly emitted: DisplayPreferences[] = [];
  readonly view = {
    groups: this.groups,
    draft: this.draft,
    choose: (key: keyof DisplayPreferences, value: string) => this.choose(key, value),
    reset: () => this.reset(),
    save: () => this.save(),
    step: (choices: readonly { value: string; label: string }[], current: string, key: string) =>
      this.step(choices, current, key),
  };

  constructor() {
    super();
    this.saved.subscribe((prefs) => this.emitted.push(prefs));
  }
}

function dialog(value: DisplayPreferences, defaults: DisplayPreferences = COMPACT) {
  given = { value, defaults };
  const injector = Injector.create({ providers: [] });
  return runInInjectionContext(injector, () => new Probe());
}

describe('Preferences dialog (WEB-032 AC 2)', () => {
  it('offers density, text size and reduce motion with the design labels', () => {
    const probe = dialog(COMPACT);
    expect(probe.view.groups.map((group) => group.label)).toEqual([
      'Density',
      'Text size',
      'Reduce motion',
    ]);
    expect(probe.view.groups[2].choices.map((choice) => choice.label)).toEqual([
      'Follow device',
      'On',
      'Off',
    ]);
  });

  it('saves Comfortable and Large and closes', () => {
    const probe = dialog(COMPACT);
    probe.open.set(true);
    probe.view.choose('density', 'comfortable');
    probe.view.choose('textSize', 'large');
    probe.view.save();
    expect(probe.emitted).toEqual([
      { density: 'comfortable', textSize: 'large', reducedMotion: 'system' },
    ]);
    expect(probe.open()).toBe(false);
  });

  it('discards an unsaved choice when it opens again', () => {
    const probe = dialog(COMPACT);
    probe.open.set(true);
    probe.view.choose('textSize', 'small');
    probe.open.set(false);
    probe.open.set(true);
    expect(probe.view.draft()).toEqual(COMPACT);
    expect(probe.emitted).toEqual([]);
  });

  it('restores the device defaults on Reset to defaults without saving', () => {
    const touch: DisplayPreferences = { ...COMPACT, density: 'comfortable' };
    const probe = dialog({ density: 'compact', textSize: 'large', reducedMotion: 'on' }, touch);
    probe.open.set(true);
    probe.view.reset();
    expect(probe.view.draft()).toEqual(touch);
    expect(probe.emitted).toEqual([]);
  });

  it('moves the choice with arrow keys, wrapping, and Home and End (radio pattern)', () => {
    const probe = dialog(COMPACT);
    const sizes = probe.view.groups[1].choices;
    expect(probe.view.step(sizes, 'default', 'ArrowRight')).toBe(2);
    expect(probe.view.step(sizes, 'large', 'ArrowDown')).toBe(0);
    expect(probe.view.step(sizes, 'small', 'ArrowLeft')).toBe(2);
    expect(probe.view.step(sizes, 'default', 'ArrowUp')).toBe(0);
    expect(probe.view.step(sizes, 'large', 'Home')).toBe(0);
    expect(probe.view.step(sizes, 'small', 'End')).toBe(2);
    expect(probe.view.step(sizes, 'small', 'Tab')).toBeUndefined();
  });
});
