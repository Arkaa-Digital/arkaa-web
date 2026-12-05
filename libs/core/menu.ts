/** A shell menu entry. `permission` is an IAM VIEW permission; `module` a licensed module code. */
export interface MenuItem {
  label: string;
  route: string;
  permission?: string;
  module?: string;
}

/**
 * BR-SHL-01: show only screens the user may view and the tenant has licensed.
 * Hiding is not security; every API checks again on the server.
 */
export function buildMenu(
  items: readonly MenuItem[],
  permissions: readonly string[],
  licences: readonly string[],
): MenuItem[] {
  const granted = new Set(permissions);
  const licensed = new Set(licences);
  return items.filter(
    (item) =>
      (!item.permission || granted.has(item.permission)) &&
      (!item.module || licensed.has(item.module)),
  );
}
