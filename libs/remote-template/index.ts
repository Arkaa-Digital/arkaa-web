import { ChangeDetectionStrategy, Component } from '@angular/core';
import type { Routes } from '@angular/router';

/** Starting point for a module UI remote: the shell mounts REMOTE_ROUTES under the module route. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-remote-template',
  template: `<h1 class="text-page font-semibold">Module template</h1>
    <p>This screen is served by its own remote and loads only when the module is licensed.</p>`,
})
export class RemoteTemplate {}

export const REMOTE_ROUTES: Routes = [{ path: '', component: RemoteTemplate }];
