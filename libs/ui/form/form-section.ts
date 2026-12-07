import { ChangeDetectionStrategy, Component, effect, input, model, signal } from '@angular/core';
import type { AbstractControl, FormGroup } from '@angular/forms';

let nextId = 0;

function invalidLeaves(control: AbstractControl): number {
  const children = (control as FormGroup).controls;
  if (children && Object.keys(children).length) {
    return Object.values(children).reduce((sum, child) => sum + invalidLeaves(child), 0);
  }
  return control.invalid && control.touched ? 1 : 0;
}

/** Collapsible form section whose header shows how many touched fields are invalid (text, not colour alone). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-form-section',
  template: `
    <section class="rounded-card border border-border bg-surface">
      <h3 class="m-0">
        <button
          type="button"
          class="flex min-h-10 w-full items-center gap-2 px-3 py-2 text-left text-section font-semibold"
          [attr.aria-expanded]="expanded()"
          [attr.aria-controls]="id"
          (click)="expanded.set(!expanded())"
        >
          <span aria-hidden="true">{{ expanded() ? '▾' : '▸' }}</span>
          {{ title() }}
          @if (errors()) {
            <span class="ml-auto rounded bg-flag-mlc-bg px-2 text-caption text-error">
              {{ errors() }} {{ errors() === 1 ? 'error' : 'errors' }}
            </span>
          }
        </button>
      </h3>
      <div [id]="id" class="grid gap-4 p-3 sm:grid-cols-2" [hidden]="!expanded()">
        <ng-content />
      </div>
    </section>
  `,
})
export class FormSection {
  readonly title = input.required<string>();
  readonly group = input.required<FormGroup>();
  readonly expanded = model(true);
  protected readonly id = `arkaa-section-${nextId++}`;
  protected readonly errors = signal(0);

  constructor() {
    effect((onCleanup) => {
      const group = this.group();
      const update = () => this.errors.set(invalidLeaves(group));
      update();
      const subscription = group.events.subscribe(update);
      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Opens the section when it has errors; returns whether it did. */
  revealErrors(): boolean {
    const count = invalidLeaves(this.group());
    this.errors.set(count);
    if (count) this.expanded.set(true);
    return count > 0;
  }
}
