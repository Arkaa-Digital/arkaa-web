import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterOutlet } from '@angular/router';
import { REMOTE_ROUTES } from './src/app/features/template';

/** Runs the remote on its own for development; the shell loads only the exposed routes. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-remote',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
class RemoteApp {}

bootstrapApplication(RemoteApp, {
  providers: [provideZonelessChangeDetection(), provideRouter(REMOTE_ROUTES)],
}).catch((error: unknown) => console.error(error));
