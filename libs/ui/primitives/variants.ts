/** Class recipes for the libs/ui primitives. Colours come from tokens.css only. */

export type ButtonVariant =
  'primary' | 'secondary' | 'tertiary' | 'ghost' | 'quiet' | 'danger' | 'danger-outline';
export type ButtonSize = 'default' | 'compact';

const BUTTON_BASE =
  'relative inline-flex items-center justify-center gap-2 rounded-control font-medium text-body ' +
  'transition-colors duration-(--motion-instant) ease-(--ease-standard) ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-contrast hover:bg-[color-mix(in_srgb,var(--color-primary),black_6%)] ' +
    'active:bg-[color-mix(in_srgb,var(--color-primary),black_10%)]',
  secondary:
    'border border-border-strong bg-surface text-text hover:bg-row-hover ' +
    'aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent-text ' +
    // A segment of a choice group (role=radio) shows its selection the same way (DOC-009).
    'aria-checked:border-accent aria-checked:bg-accent-soft aria-checked:font-semibold aria-checked:text-accent-text',
  /** Text button (standard 04 §4 tertiary); `ghost` is the same look kept for existing screens. */
  tertiary: 'bg-transparent text-primary hover:bg-row-hover active:bg-accent-soft',
  ghost: 'bg-transparent text-primary hover:bg-row-hover active:bg-accent-soft',
  /** Top bar and menu rows: text colour at rest, accent wash on hover and while its panel is open. */
  quiet:
    'bg-transparent text-text hover:bg-accent-soft hover:text-accent-text ' +
    'aria-expanded:bg-accent-soft aria-expanded:text-accent-text aria-pressed:bg-accent-soft aria-pressed:text-accent-text',
  danger:
    'bg-error text-primary-contrast hover:bg-[color-mix(in_srgb,var(--color-error),black_6%)] ' +
    'active:bg-[color-mix(in_srgb,var(--color-error),black_10%)]',
  /** A destructive action offered in a list (DOC-007 04c); its confirmation uses danger. */
  'danger-outline': 'border border-error bg-surface text-error hover:bg-row-hover',
};

export function buttonClasses(variant: ButtonVariant, size: ButtonSize, iconOnly: boolean): string {
  // Literal class names, so the style build finds them.
  const box = iconOnly
    ? size === 'compact'
      ? 'size-(--size-control-small) shrink-0'
      : 'size-(--size-control) shrink-0'
    : size === 'compact'
      ? 'min-h-(--size-control-small) px-2.5'
      : 'min-h-(--size-control) px-3';
  return `${BUTTON_BASE} ${BUTTON_VARIANT[variant]} ${box}`;
}

/**
 * An icon-only button has no visible text, so it must carry an accessible name; the same text is
 * shown as its tooltip. Returns the problem, or null when the button is usable.
 */
export function iconOnlyProblem(
  iconOnly: boolean,
  label: string | null | undefined,
): string | null {
  return iconOnly && !label?.trim()
    ? 'An icon-only button needs a label (aria-label and tooltip).'
    : null;
}

export type StatusTone = 'neutral' | 'waiting' | 'doctor' | 'billing' | 'done' | 'danger';

const STATUS_TONE: Record<StatusTone, string> = {
  neutral: 'bg-surface-muted text-text-muted',
  waiting: 'bg-status-waiting text-status-waiting-text',
  doctor: 'bg-status-doctor text-status-doctor-text',
  billing: 'bg-status-billing text-status-billing-text',
  done: 'bg-status-done text-status-done-text',
  danger: 'bg-flag-clinical text-flag-clinical-text',
};

export function statusChipClasses(tone: StatusTone): string {
  return `inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium ${STATUS_TONE[tone]}`;
}

/** Badge text for a count: hidden at zero, capped so the badge keeps its size. */
export function badgeText(count: number, max = 99): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > max ? `${max}+` : String(Math.floor(count));
}

export type Trend = 'up' | 'down' | 'flat';

/** Direction and readable text of a KPI change, so the trend is never colour alone. */
export function kpiTrend(current: number, previous: number | null | undefined) {
  if (previous === null || previous === undefined || previous === 0 || !Number.isFinite(previous)) {
    return null;
  }
  const change = ((current - previous) / Math.abs(previous)) * 100;
  const rounded = Math.round(change * 10) / 10;
  const trend: Trend = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat';
  const text =
    trend === 'flat'
      ? 'No change from previous period'
      : `${trend === 'up' ? 'Up' : 'Down'} ${Math.abs(rounded)}% from previous period`;
  return { trend, text };
}
