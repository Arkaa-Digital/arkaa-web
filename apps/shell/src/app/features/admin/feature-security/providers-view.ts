import { type IdentityProvider, PROVIDER_TYPES } from '@arkaa/core';
import type { Column, MenuItem, StatusTone } from '@arkaa/ui';

/** One row of the identity providers list (DOC-007 09b); codes are never shown. */
export interface ProviderRow {
  id: string;
  name: string;
  detail: string;
  domains: string;
  test: string;
  testNote: string;
  enabled: boolean;
  provider: IdentityProvider;
}

const PASSED = 'Test passed';
const NOT_TESTED = 'Not tested';

export function typeLabel(type: IdentityProvider['type']): string {
  return PROVIDER_TYPES.find((t) => t.code === type)?.label ?? 'Single sign-on';
}

/** "OpenID Connect · login.citycare.example · secret stored"; the secret itself is never known. */
export function providerDetail(provider: IdentityProvider): string {
  const address = provider.issuer.replace(/^https:\/\//i, '').replace(/\/$/, '');
  return [typeLabel(provider.type), address, provider.secretStored ? 'secret stored' : null]
    .filter(Boolean)
    .join(' · ');
}

export function providerRows(providers: IdentityProvider[]): ProviderRow[] {
  return providers.map((provider) => ({
    id: provider.id,
    name: provider.displayName,
    detail: providerDetail(provider),
    domains: provider.allowedDomains.join(', '),
    test: provider.tested ? PASSED : NOT_TESTED,
    testNote: provider.tested ? '' : 'Test before enabling',
    enabled: provider.enabled,
    provider,
  }));
}

/** Columns; the switch is off and locked until the provider passed its test, or for read-only. */
export function providerColumns(canManage: boolean): Column<ProviderRow>[] {
  return [
    { key: 'name', header: 'Provider', sub: 'detail' },
    { key: 'domains', header: 'Allowed email domains' },
    {
      key: 'test',
      header: 'Connection test',
      sub: 'testNote',
      tone: (value): StatusTone => (value === PASSED ? 'done' : 'waiting'),
    },
    {
      key: 'enabled',
      header: 'Enabled',
      toggle: {
        label: (row) => `Enable ${row.name}`,
        disabled: (row) => !canManage || (!row.enabled && !row.provider.tested),
      },
    },
  ];
}

export const PROVIDER_ACTIONS: MenuItem[] = [
  { id: 'edit', label: 'Edit' },
  { id: 'test', label: 'Test connection' },
  { id: 'delete', label: 'Delete', danger: true },
];
