import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterOutlet } from '@angular/router';
import { REMOTE_ROUTES } from '@arkaa/remote-template';

/** Runs the remote on its own for development; the shell loads only the exposed routes. */
@Component({ selector: 'arkaa-remote', imports: [RouterOutlet], template: '<router-outlet />' })
class RemoteApp {}

bootstrapApplication(RemoteApp, { providers: [provideRouter(REMOTE_ROUTES)] }).catch(
  (error: unknown) => console.error(error),
);
