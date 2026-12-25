/**
 * Panel motion (standard 04 §9) on the native modal dialog, entering through `@starting-style`:
 * drawers slide in from the right, dialogs fade and scale from 0.98, both over `--motion-panel`
 * (0 ms under reduced motion), animating only transform and opacity. Closing is immediate: the
 * panel leaves the page and the accessibility tree at once. The scrim is the token.
 */
const PANEL =
  'transition-[translate,scale,opacity] duration-(--motion-panel) ease-(--ease-entrance) ' +
  'backdrop:bg-scrim';

export const DRAWER_MOTION = `${PANEL} translate-x-full open:translate-x-0 starting:open:translate-x-full`;

export const DIALOG_MOTION =
  `${PANEL} scale-98 opacity-0 open:scale-100 open:opacity-100 ` +
  'starting:open:scale-98 starting:open:opacity-0';

/**
 * Menu, popover and tooltip entrance (standard 04 §9): a 160 ms fade with a 4 px slide down
 * (`--motion-base`, 0 ms under reduced motion), transform and opacity only.
 */
export const MENU_MOTION =
  'transition-[translate,opacity] duration-(--motion-base) ease-(--ease-entrance) ' +
  'starting:opacity-0 starting:-translate-y-1';

/** Calendar and select list panels: the same entrance as menus. */
export const POPOVER_MOTION = MENU_MOTION;

/** Tooltips: the same entrance as menus. */
export const TOOLTIP_MOTION = MENU_MOTION;
