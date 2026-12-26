import { describe, expect, it } from 'vitest';
import { kitRoutes } from './kit-routes';

describe('kit routes', () => {
  it('registers no /kit route in a production build', () => {
    expect(kitRoutes(false)).toEqual([]);
  });

  it('opens the foundations page in development and demo builds', async () => {
    const [kit] = kitRoutes(true);
    expect(kit?.path).toBe('kit');
    const foundations = kit?.children?.find((route) => route.path === 'foundations');
    const component = await foundations?.loadComponent?.();
    expect(component).toBeDefined();
    expect(kit?.children?.[0]).toMatchObject({ path: '', redirectTo: 'foundations' });
  });

  it('opens the form controls page (WEB-033)', async () => {
    const [kit] = kitRoutes(true);
    const forms = kit?.children?.find((route) => route.path === 'forms');
    expect(await forms?.loadComponent?.()).toBeDefined();
  });

  it('opens the overlays page (WEB-034)', async () => {
    const [kit] = kitRoutes(true);
    const overlays = kit?.children?.find((route) => route.path === 'overlays');
    expect(await overlays?.loadComponent?.()).toBeDefined();
  });

  it('opens the export page (WEB-036)', async () => {
    const [kit] = kitRoutes(true);
    const page = kit?.children?.find((route) => route.path === 'export');
    expect(await page?.loadComponent?.()).toBeDefined();
  });
});
