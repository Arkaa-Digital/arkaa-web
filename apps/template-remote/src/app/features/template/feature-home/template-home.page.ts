import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Starting screen of a module UI remote; copy this feature folder for a new module screen. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-remote-template',
  template: `<h1 class="text-page font-semibold">Module template</h1>
    <p>This screen is served by its own remote and loads only when the module is licensed.</p>`,
})
export class TemplateHomePage {}
