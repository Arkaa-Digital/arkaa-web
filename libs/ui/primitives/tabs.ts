import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  model,
  viewChildren,
} from '@angular/core';
import { Badge } from './badge';
import { nextIndex } from './roving';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

let nextId = 0;

/** Tab list (WAI-ARIA tabs, arrow keys move between tabs). The page renders the panel for `selected`. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-tabs',
  imports: [Badge],
  template: `
    <div
      role="tablist"
      class="flex gap-1 overflow-x-auto border-b border-border"
      [attr.aria-label]="label()"
    >
      @for (tab of tabs(); track tab.id; let i = $index) {
        <button
          #tabButton
          type="button"
          role="tab"
          [id]="prefix + tab.id"
          [attr.aria-selected]="tab.id === selected()"
          [tabIndex]="tab.id === selected() ? 0 : -1"
          class="-mb-px inline-flex min-h-10 items-center gap-2 border-b-2 px-3 text-body font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-primary"
          [class.border-primary]="tab.id === selected()"
          [class.text-primary-dark]="tab.id === selected()"
          [class.border-transparent]="tab.id !== selected()"
          [class.text-text-muted]="tab.id !== selected()"
          (click)="selected.set(tab.id)"
          (keydown)="move($event, i)"
        >
          {{ tab.label }}
          @if (tab.count !== undefined) {
            <arkaa-badge [count]="tab.count" />
          }
        </button>
      }
    </div>
  `,
})
export class Tabs {
  readonly tabs = input.required<TabItem[]>();
  readonly label = input.required<string>();
  readonly selected = model.required<string>();
  protected readonly prefix = `arkaa-tab-${nextId++}-`;
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  protected move(event: KeyboardEvent, index: number) {
    const target = nextIndex(event.key, index, this.tabs().length);
    const tab = target === null ? undefined : this.tabs()[target];
    if (target === null || !tab) return;
    event.preventDefault();
    this.selected.set(tab.id);
    this.buttons()[target]?.nativeElement.focus();
  }
}
