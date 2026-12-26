import type { Routes } from '@angular/router';

/**
 * WEB-032: the `/kit` gallery exists only in development and demo builds; a production build
 * registers no route for it, so `/kit` falls through to the shell's not-found handling.
 */
export function kitRoutes(enabled: boolean): Routes {
  if (!enabled) return [];
  return [
    {
      path: 'kit',
      title: 'Kit',
      children: [
        { path: '', pathMatch: 'full', redirectTo: 'foundations' },
        {
          path: 'foundations',
          loadComponent: () => import('./kit-foundations').then((kit) => kit.KitFoundations),
        },
        {
          path: 'forms',
          title: 'Form controls',
          loadComponent: () => import('./kit-forms').then((kit) => kit.KitForms),
        },
        {
          path: 'overlays',
          title: 'Overlays and feedback',
          loadComponent: () => import('./kit-overlays').then((kit) => kit.KitOverlays),
        },
        {
          path: 'export',
          title: 'Export',
          loadComponent: () => import('./kit-export').then((kit) => kit.KitExport),
        },
      ],
    },
  ];
}
