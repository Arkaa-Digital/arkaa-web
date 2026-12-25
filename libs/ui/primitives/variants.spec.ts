import { describe, expect, it } from 'vitest';
import { badgeText, buttonClasses, iconOnlyProblem, kpiTrend, statusChipClasses } from './variants';

describe('button classes', () => {
  it('gives each variant its own token colours', () => {
    expect(buttonClasses('primary', 'default', false)).toContain(
      'bg-primary text-primary-contrast',
    );
    expect(buttonClasses('secondary', 'default', false)).toContain('border-border-strong');
    expect(buttonClasses('ghost', 'default', false)).toContain('bg-transparent');
    expect(buttonClasses('danger', 'default', false)).toContain('bg-error');
    expect(buttonClasses('danger-outline', 'default', false)).toContain('border-error');
    expect(buttonClasses('tertiary', 'default', false)).toContain('bg-transparent text-primary');
  });

  it('darkens filled buttons 6 % on hover and 10 % when pressed (standard 04 §4)', () => {
    const primary = buttonClasses('primary', 'default', false);
    expect(primary).toContain('hover:bg-[color-mix(in_srgb,var(--color-primary),black_6%)]');
    expect(primary).toContain('active:bg-[color-mix(in_srgb,var(--color-primary),black_10%)]');
    expect(buttonClasses('danger', 'default', false)).toContain(
      'hover:bg-[color-mix(in_srgb,var(--color-error),black_6%)]',
    );
  });

  it('keeps quiet buttons in text colour and marks an open panel with the accent wash', () => {
    const quiet = buttonClasses('quiet', 'default', true);
    expect(quiet).toContain('text-text');
    expect(quiet).toContain('aria-expanded:bg-accent-soft');
    expect(quiet).toContain('aria-pressed:text-accent-text');
  });

  it('marks the chosen segment of a choice group like a pressed button (DOC-009)', () => {
    const secondary = buttonClasses('secondary', 'compact', false);
    expect(secondary).toContain('aria-checked:bg-accent-soft');
    expect(secondary).toContain('aria-checked:border-accent');
  });

  it('takes the control height of the density, and the small control height when compact', () => {
    expect(buttonClasses('primary', 'default', false)).toContain('min-h-(--size-control)');
    expect(buttonClasses('primary', 'compact', false)).toContain('min-h-(--size-control-small)');
    expect(buttonClasses('ghost', 'default', true)).toContain('size-(--size-control)');
    expect(buttonClasses('ghost', 'compact', true)).toContain('size-(--size-control-small)');
  });

  it('shows a visible focus ring and a disabled state', () => {
    const classes = buttonClasses('secondary', 'default', false);
    expect(classes).toContain('focus-visible:outline-2');
    expect(classes).toContain('disabled:opacity-50');
  });
});

describe('icon-only buttons', () => {
  it('require a label', () => {
    expect(iconOnlyProblem(true, '')).toMatch(/needs a label/);
    expect(iconOnlyProblem(true, '   ')).toMatch(/needs a label/);
    expect(iconOnlyProblem(true, undefined)).toMatch(/needs a label/);
  });

  it('accept a labelled icon button and any text button', () => {
    expect(iconOnlyProblem(true, 'Edit user')).toBeNull();
    expect(iconOnlyProblem(false, null)).toBeNull();
  });
});

describe('status chip', () => {
  it('uses the status token pair for each tone', () => {
    expect(statusChipClasses('waiting')).toContain('bg-status-waiting text-status-waiting-text');
    expect(statusChipClasses('done')).toContain('bg-status-done text-status-done-text');
    expect(statusChipClasses('danger')).toContain('bg-flag-clinical');
    expect(statusChipClasses('neutral')).toContain('text-text-muted');
  });
});

describe('badge text', () => {
  it('hides zero, negative and invalid counts', () => {
    expect(badgeText(0)).toBeNull();
    expect(badgeText(-3)).toBeNull();
    expect(badgeText(Number.NaN)).toBeNull();
  });

  it('caps large counts', () => {
    expect(badgeText(7)).toBe('7');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
    expect(badgeText(12, 9)).toBe('9+');
  });
});

describe('KPI trend', () => {
  it('describes the change in words, not colour alone', () => {
    expect(kpiTrend(120, 100)).toEqual({ trend: 'up', text: 'Up 20% from previous period' });
    expect(kpiTrend(75, 100)).toEqual({ trend: 'down', text: 'Down 25% from previous period' });
    expect(kpiTrend(100, 100)).toEqual({ trend: 'flat', text: 'No change from previous period' });
  });

  it('has no trend without a usable previous value', () => {
    expect(kpiTrend(10, null)).toBeNull();
    expect(kpiTrend(10, undefined)).toBeNull();
    expect(kpiTrend(10, 0)).toBeNull();
  });
});
