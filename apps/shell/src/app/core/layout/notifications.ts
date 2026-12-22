import { ChangeDetectionStrategy, Component, ElementRef, viewChild } from '@angular/core';
import { Button, Icon } from '@arkaa/ui';
import { Disclosure } from './disclosure';

/** Bell and notifications panel. Nothing publishes notifications yet, so it shows the empty state. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-notifications',
  imports: [Button, Icon],
  host: { '(document:click)': 'outside($event)', '(keydown.escape)': 'close(true)' },
  template: `
    <button
      #trigger
      arkaaButton
      variant="quiet"
      type="button"
      [iconOnly]="true"
      label="Notifications"
      aria-controls="arkaa-notifications"
      [attr.aria-expanded]="open()"
      (click)="toggle()"
    >
      <arkaa-icon name="bell" />
    </button>
    @if (open()) {
      <section
        #panel
        id="arkaa-notifications"
        aria-label="Notifications"
        tabindex="-1"
        class="fixed top-[52px] right-3 z-30 w-[320px] max-w-[calc(100vw-24px)] rounded-card border border-border bg-surface p-6 text-center shadow-[0_12px_32px_rgb(42_35_32/0.16)]"
      >
        <span
          class="mb-2 inline-grid size-12 place-items-center rounded-full bg-accent-soft text-accent-text"
        >
          <arkaa-icon name="bell" />
        </span>
        <p class="m-0 font-semibold">You are all caught up</p>
        <p class="m-0 text-dense text-text-muted">New notifications appear here.</p>
      </section>
    }
  `,
})
export class Notifications extends Disclosure {
  protected readonly trigger = viewChild.required('trigger', { read: ElementRef });
  protected readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  protected override opened() {
    this.panel()?.nativeElement.focus();
  }
}
