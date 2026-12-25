import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { controlClasses } from '../form/field';
import { Icon } from '../primitives/icon';

/**
 * Kit search field (standard 04 §4, §6): a search icon, the control states of every kit input
 * and a clear button once there is text. The placeholder names what it searches, e.g.
 * "Search name, UHID or mobile"; the label is the accessible name.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-search-field',
  imports: [Icon],
  host: { class: 'relative block' },
  template: `
    <arkaa-icon
      name="search"
      [size]="16"
      class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-text-muted"
    />
    <input
      type="search"
      autocomplete="off"
      [class]="classes"
      [attr.aria-label]="label()"
      [placeholder]="placeholder()"
      [value]="value()"
      (input)="typed($event)"
      (keydown.escape)="clear()"
    />
    @if (hasText()) {
      <button
        type="button"
        class="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-control text-text-muted hover:bg-row-hover hover:text-text"
        aria-label="Clear search"
        title="Clear search"
        (click)="clear()"
      >
        <arkaa-icon name="close" [size]="16" />
      </button>
    }
  `,
})
export class SearchField {
  readonly label = input.required<string>();
  readonly placeholder = input('Search');
  readonly value = model('');
  protected readonly classes = `${controlClasses('input')} pr-8 pl-8 [&::-webkit-search-cancel-button]:appearance-none`;
  protected readonly hasText = computed(() => this.value().length > 0);

  protected typed(event: Event) {
    this.value.set((event.target as HTMLInputElement).value);
  }

  protected clear() {
    this.value.set('');
  }
}
