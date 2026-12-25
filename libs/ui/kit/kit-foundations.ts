import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PageHeader } from '../primitives/page-header';

/**
 * WEB-032 `/kit` foundations page: the v2 type scale, colours, spacing, radius, elevation and motion
 * tokens as they render in the current density and text size. Later kit stories add a page per
 * component family.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-kit-foundations',
  imports: [PageHeader],
  template: `
    <arkaa-page-header title="Foundations" />
    <section aria-labelledby="kit-type" class="mb-8">
      <h2 id="kit-type" class="mb-3 text-section font-semibold">Typography</h2>
      <dl class="m-0 grid gap-2">
        @for (sample of type; track sample.token) {
          <div class="flex items-baseline gap-4 border-b border-border pb-2">
            <dt class="w-24 shrink-0 text-caption text-text-muted">{{ sample.token }}</dt>
            <dd class="m-0" [class]="sample.className">{{ sample.text }}</dd>
          </div>
        }
      </dl>
    </section>
    <section aria-labelledby="kit-colour" class="mb-8">
      <h2 id="kit-colour" class="mb-3 text-section font-semibold">Colour</h2>
      <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3 p-0">
        @for (colour of colours; track colour.name) {
          <li class="rounded-card border border-border bg-surface p-2">
            <span
              aria-hidden="true"
              class="mb-2 block h-8 rounded-[6px]"
              [class]="colour.swatch"
            ></span>
            <span class="text-caption">{{ colour.name }}</span>
          </li>
        }
      </ul>
    </section>
    <section aria-labelledby="kit-space" class="mb-8">
      <h2 id="kit-space" class="mb-3 text-section font-semibold">Spacing</h2>
      <ul class="m-0 grid list-none gap-2 p-0">
        @for (step of spacing; track step) {
          <li class="flex items-center gap-4">
            <span class="w-24 text-caption text-text-muted">{{ step }} px</span>
            <span
              aria-hidden="true"
              class="h-3 rounded-[2px] bg-accent"
              [style.width.px]="step"
            ></span>
          </li>
        }
      </ul>
    </section>
    <section aria-labelledby="kit-elevation" class="mb-8">
      <h2 id="kit-elevation" class="mb-3 text-section font-semibold">Radius and elevation</h2>
      <div class="flex flex-wrap gap-6">
        <div class="w-40 rounded-card border border-border bg-surface p-4 text-caption">
          Flat, 8 px
        </div>
        <div class="w-40 rounded-card bg-surface p-4 text-caption shadow-raised">Raised, 8 px</div>
        <div class="w-40 rounded-dialog bg-surface p-4 text-caption shadow-overlay">
          Overlay, 10 px
        </div>
      </div>
    </section>
    <section aria-labelledby="kit-motion">
      <h2 id="kit-motion" class="mb-3 text-section font-semibold">Motion</h2>
      <dl class="m-0 grid gap-2">
        @for (motion of motions; track motion.token) {
          <div class="flex items-baseline gap-4 border-b border-border pb-2">
            <dt class="w-36 shrink-0 text-caption text-text-muted">{{ motion.token }}</dt>
            <dd class="m-0 text-body">{{ motion.use }}</dd>
          </div>
        }
      </dl>
    </section>
  `,
})
export class KitFoundations {
  protected readonly type = [
    { token: 'page', className: 'text-page font-semibold', text: 'Patient registration' },
    { token: 'section', className: 'text-section font-semibold', text: 'Contact details' },
    { token: 'body', className: 'text-body', text: 'Default text, inputs and buttons' },
    { token: 'dense', className: 'text-dense tabular-nums', text: 'Grid cell 1,250.00' },
    { token: 'label', className: 'text-label font-medium', text: 'Mobile number' },
    { token: 'caption', className: 'text-caption text-text-muted', text: 'Updated 2 minutes ago' },
  ];
  protected readonly colours = [
    { name: 'Primary', swatch: 'bg-primary' },
    { name: 'Accent', swatch: 'bg-accent' },
    { name: 'Accent soft', swatch: 'bg-accent-soft' },
    { name: 'Surface muted', swatch: 'bg-surface-muted' },
    { name: 'Border strong', swatch: 'bg-border-strong' },
    { name: 'Text', swatch: 'bg-text' },
    { name: 'Success', swatch: 'bg-success' },
    { name: 'Warning', swatch: 'bg-warning' },
    { name: 'Error', swatch: 'bg-error' },
    { name: 'Information', swatch: 'bg-info' },
  ];
  protected readonly spacing = [2, 4, 8, 12, 16, 20, 24, 32, 40];
  protected readonly motions = [
    { token: '--motion-instant', use: '70 ms: hover and press colour changes' },
    { token: '--motion-fast', use: '120 ms: focus ring, checkbox, radio, switch, chip' },
    { token: '--motion-base', use: '160 ms: menus, popovers, select lists, tooltips' },
    { token: '--motion-panel', use: '200 ms: drawers and dialogs' },
  ];
}
