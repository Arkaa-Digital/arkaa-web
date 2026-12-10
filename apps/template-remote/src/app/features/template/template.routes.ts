import type { Routes } from '@angular/router';

/** Routes the shell mounts under the module route; each screen is loaded on first visit. */
export const REMOTE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./feature-home').then((feature) => feature.TemplateHomePage),
  },
];
