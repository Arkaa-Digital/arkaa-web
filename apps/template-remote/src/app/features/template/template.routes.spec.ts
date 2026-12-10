import { describe, expect, it } from 'vitest';
import { REMOTE_ROUTES } from '.';
import { TemplateHomePage } from './feature-home';

describe('template plug-in routes', () => {
  it('publishes one start route through the plug-in index', () => {
    expect(REMOTE_ROUTES.map((route) => route.path)).toEqual(['']);
  });

  it('loads the start screen lazily, on the first visit of the module route', async () => {
    const [start] = REMOTE_ROUTES;
    expect(start?.component).toBeUndefined();
    expect(await start?.loadComponent?.()).toBe(TemplateHomePage);
  });
});
