import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  model,
  output,
} from '@angular/core';
import {
  Button,
  type Density,
  Dialog,
  type DisplayPreferences,
  type ReducedMotion,
  type TextSize,
} from '@arkaa/ui';

interface Choice<T extends string> {
  value: T;
  label: string;
}

const DENSITY: readonly Choice<Density>[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'comfortable', label: 'Comfortable' },
];
const TEXT_SIZE: readonly Choice<TextSize>[] = [
  { value: 'small', label: 'Small' },
  { value: 'default', label: 'Default' },
  { value: 'large', label: 'Large' },
];
const MOTION: readonly Choice<ReducedMotion>[] = [
  { value: 'system', label: 'Follow device' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

/**
 * Preferences dialog (DOC-009 01b-preferences, WEB-032 AC 2): density, text size and reduced
 * motion for the signed-in user on this device. Nothing changes until Save.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-preferences-dialog',
  imports: [Button, Dialog],
  template: `
    <arkaa-dialog title="Preferences" size="narrow" [(open)]="open">
      <div class="grid gap-4 p-4">
        <p class="m-0 text-body text-text-muted">
          How screens look for you on this device. Other people using this device keep their own.
        </p>
        @for (group of groups; track group.key) {
          <div class="grid gap-1.5">
            <span [id]="'arkaa-pref-' + group.key" class="text-label font-medium">{{
              group.label
            }}</span>
            <div
              role="radiogroup"
              class="flex flex-wrap gap-1"
              [attr.aria-labelledby]="'arkaa-pref-' + group.key"
            >
              @for (choice of group.choices; track choice.value) {
                <button
                  arkaaButton
                  variant="secondary"
                  size="compact"
                  type="button"
                  role="radio"
                  [attr.aria-checked]="draft()[group.key] === choice.value"
                  (click)="choose(group.key, choice.value)"
                >
                  {{ choice.label }}
                </button>
              }
            </div>
            <p class="m-0 text-caption text-text-muted">{{ group.hint }}</p>
          </div>
        }
      </div>
      <button arkaaButton variant="secondary" type="button" dialog-actions (click)="reset()">
        Reset to defaults
      </button>
      <button
        arkaaButton
        variant="secondary"
        type="button"
        dialog-actions
        (click)="open.set(false)"
      >
        Cancel
      </button>
      <button arkaaButton variant="primary" type="button" dialog-actions (click)="save()">
        Save
      </button>
    </arkaa-dialog>
  `,
})
export class PreferencesDialog {
  readonly open = model(false);
  /** The user's current choice, shown when the dialog opens. */
  readonly value = input.required<DisplayPreferences>();
  /** The device defaults that Reset to defaults restores. */
  readonly defaults = input.required<DisplayPreferences>();
  readonly saved = output<DisplayPreferences>();

  protected readonly groups = [
    {
      key: 'density',
      label: 'Density',
      choices: DENSITY,
      hint: 'Compact shows more rows on a laptop. Comfortable gives larger targets for touch.',
    },
    {
      key: 'textSize',
      label: 'Text size',
      choices: TEXT_SIZE,
      hint: 'Applies to every screen. Grids also keep their own text size.',
    },
    {
      key: 'reducedMotion',
      label: 'Reduce motion',
      choices: MOTION,
      hint: 'On removes movement from drawers, menus and messages.',
    },
  ] as const;
  /** Starts from the current choice each time the dialog opens; Cancel discards it. */
  protected readonly draft = linkedSignal<DisplayPreferences>(() => {
    this.open();
    return { ...this.value() };
  });

  protected choose(key: keyof DisplayPreferences, value: string) {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected reset() {
    this.draft.set({ ...this.defaults() });
  }

  protected save() {
    this.saved.emit({ ...this.draft() });
    this.open.set(false);
  }
}
