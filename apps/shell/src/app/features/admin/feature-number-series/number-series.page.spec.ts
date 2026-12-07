import { Injector, runInInjectionContext } from '@angular/core';
import {
  InMemoryNumberSeriesApi,
  type NewNumberSeries,
  type NumberSeries,
  NumberSeriesApi,
  ShellSession,
} from '@arkaa/core';
import { describe, expect, it, vi } from 'vitest';
import { NumberSeriesStore } from '../data-access';
import { NumberSeriesScreen } from './number-series.page';

/** Exposes the screen's protected state and actions to the test; synthetic data only. */
class Screen extends NumberSeriesScreen {
  readonly state = {
    series: this.series,
    drawerOpen: this.drawerOpen,
    drawerError: this.drawerError,
    editing: this.editing,
    message: this.message,
    canEdit: this.canEdit,
    locked: this.locked,
    issues: this.issues,
    form: this.form,
  };
  setDraft(draft: NewNumberSeries) {
    this.form.patchValue(draft);
  }
  run = {
    edit: (s: NumberSeries | null) => this.edit(s),
    save: () => this.save(),
  };
}

async function open(permissions = ['CFG.NUM.VIEW', 'CFG.NUM.EDIT']) {
  const api = new InMemoryNumberSeriesApi();
  const injector = Injector.create({
    providers: [
      { provide: NumberSeriesApi, useValue: api },
      NumberSeriesStore,
      { provide: ShellSession, useValue: { permissions: () => permissions } },
    ],
  });
  const screen = runInInjectionContext(injector, () => new Screen());
  await vi.waitFor(() => expect(screen.state.series().length).toBeGreaterThan(0));
  return { api, screen };
}

const series = (code: string, pattern = 'OP{SEQ:6}', gstInvoice = false): NewNumberSeries => ({
  code,
  module: 'OPD',
  pattern,
  scope: 'FACILITY',
  resetRule: 'YEARLY',
  gapFree: false,
  gstInvoice,
});

describe('Number series screen (NUM-S01)', () => {
  it('lists the series with their last issued number', async () => {
    const { screen } = await open();
    const uhid = screen.state.series().find((s) => s.code === 'UHID');
    expect(uhid?.lastIssued).toBe('UH00000042');
  });

  it('creates a series and lists it', async () => {
    const { screen } = await open();
    screen.run.edit(null);
    screen.setDraft(series('opd'));
    await screen.run.save();
    expect(screen.state.drawerOpen()).toBe(false);
    expect(screen.state.message()).toBe('Series OPD saved.');
    expect(screen.state.series().map((s) => s.code)).toContain('OPD');
  });

  it('BR-NUM-01: a duplicate code is refused with a reason', async () => {
    const { screen } = await open();
    screen.run.edit(null);
    screen.setDraft(series('uhid'));
    await screen.run.save();
    expect(screen.state.drawerOpen()).toBe(true);
    expect(screen.state.drawerError()).toBe('This code is already used in the tenant');
  });

  it('BR-NUM-04: a GST invoice pattern longer than 16 characters is refused', async () => {
    const { screen } = await open();
    screen.run.edit(null);
    screen.setDraft(series('gst2', 'INVOICE/{FY}/{SEQ:8}', true));
    expect(screen.state.issues()).toContain('A GST invoice number can be at most 16 characters');
    await screen.run.save();
    expect(screen.state.drawerError()).toBe('Fix the pattern first');
    expect(screen.state.series().map((s) => s.code)).not.toContain('GST2');
  });

  it('BR-NUM-05: the pattern is read-only once a number was issued, and says why', async () => {
    const { screen } = await open();
    const uhid = screen.state.series().find((s) => s.code === 'UHID')!;
    screen.run.edit(uhid);
    expect(screen.state.locked()).toContain('UH00000042');
  });

  it('BR-NUM-05: the pattern of an unused series can change', async () => {
    const { screen } = await open();
    const inv = screen.state.series().find((s) => s.code === 'INV')!;
    screen.run.edit(inv);
    expect(screen.state.locked()).toBe('');
    screen.setDraft({ ...inv, pattern: 'IN/{FY}/{SEQ:6}' });
    await screen.run.save();
    expect(screen.state.series().find((s) => s.code === 'INV')?.pattern).toBe('IN/{FY}/{SEQ:6}');
  });

  it('keeps the drawer in a typed reactive form, with fixed fields disabled while editing', async () => {
    const { screen } = await open();
    const inv = screen.state.series().find((s) => s.code === 'INV')!;
    screen.run.edit(inv);
    expect(screen.state.form.controls.scope.disabled).toBe(true);
    expect(screen.state.form.controls.pattern.value).toBe(inv.pattern);
    screen.run.edit(null);
    expect(screen.state.form.controls.scope.enabled).toBe(true);
    expect(screen.state.form.controls.code.value).toBe('');
    expect(screen.state.form.controls.code.hasError('required')).toBe(true);
  });

  it('without the edit permission the screen is read-only', async () => {
    const { screen } = await open(['CFG.NUM.VIEW']);
    expect(screen.state.canEdit()).toBe(false);
    screen.run.edit(null);
    expect(screen.state.drawerOpen()).toBe(false);
  });
});
