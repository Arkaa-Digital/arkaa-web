/**
 * Panel motion (standard 04 §9) on the native modal dialog, entering through `@starting-style`:
 * drawers slide in from the right, dialogs fade and scale from 0.98, both over `--motion-panel`
 * (0 ms under reduced motion), animating only transform and opacity. The scrim is the token.
 */
const PANEL =
  'transition-[translate,scale,opacity,display,overlay] transition-discrete ' +
  'duration-(--motion-panel) ease-(--ease-entrance) backdrop:bg-scrim';

export const DRAWER_MOTION = `${PANEL} translate-x-full open:translate-x-0 starting:open:translate-x-full`;

export const DIALOG_MOTION =
  `${PANEL} scale-98 opacity-0 open:scale-100 open:opacity-100 ` +
  'starting:open:scale-98 starting:open:opacity-0';
