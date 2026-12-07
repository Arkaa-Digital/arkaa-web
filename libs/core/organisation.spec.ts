import { beforeEach, describe, expect, it } from 'vitest';
import {
  facilityToday,
  InMemoryOrganisationApi,
  isGstin,
  type NewFacility,
  OrganisationError,
  validateFacility,
  validateProfile,
} from './organisation';

const clinic: NewFacility = {
  code: 'east-clinic',
  name: 'East Clinic',
  type: 'CLINIC',
  stateCode: '29',
  timezone: '',
  hfrId: null,
  nabhStatus: 'NONE',
  gstin: null,
};

describe('organisation rules (TEN-S01/S02)', () => {
  it('checks the GSTIN format', () => {
    expect(isGstin('00AAAAA0000A1Z0')).toBe(true);
    expect(isGstin('00aaaaa0000a1z0')).toBe(false);
    expect(isGstin('00AAAAA0000A1X0')).toBe(false);
    expect(isGstin('00AAAAA0000A1Z')).toBe(false);
  });

  it('requires profile names, a time zone and a valid contact and billing GSTIN', () => {
    const errors = validateProfile({
      legalName: ' ',
      displayName: 'Demo',
      defaultTimezone: '',
      contact: { name: 'Contact', designation: '', mobile: '12345', email: 'nope' },
      billingGstin: 'BAD',
    });
    expect(errors).toEqual({
      legalName: 'Enter the legal name',
      defaultTimezone: 'Choose a time zone',
      mobile: 'Enter a 10-digit mobile number',
      email: 'Enter a valid email address',
      billingGstin: 'Enter a 15-character GSTIN, e.g. 00AAAAA0000A1Z0',
    });
  });

  it('accepts a facility without optional fields and rejects bad ones', () => {
    expect(validateFacility(clinic)).toEqual({});
    expect(
      validateFacility({ ...clinic, code: 'bad code!', name: '', stateCode: '', gstin: 'X' }),
    ).toEqual({
      code: 'Use letters, digits and hyphens (up to 20)',
      name: 'Enter the facility name',
      stateCode: 'Choose a state',
      gstin: 'Enter a 15-character GSTIN, e.g. 00AAAAA0000A1Z0',
    });
  });
});

describe('facilityToday (BR-TEN-02)', () => {
  // 20:00 UTC on 31 Dec is already 1 Jan in Kolkata (UTC+05:30) but still 31 Dec in New York.
  const nearMidnight = new Date('2026-12-31T20:00:00Z');

  it('uses the tenant time zone when the facility inherits it, across the UTC day boundary', () => {
    expect(facilityToday('', 'Asia/Kolkata', nearMidnight)).toBe('2027-01-01');
    expect(facilityToday(undefined, 'Asia/Kolkata', nearMidnight)).toBe('2027-01-01');
  });

  it("prefers the facility's own time zone", () => {
    expect(facilityToday('America/New_York', 'Asia/Kolkata', nearMidnight)).toBe('2026-12-31');
  });
});

describe('InMemoryOrganisationApi', () => {
  let api: InMemoryOrganisationApi;

  beforeEach(() => {
    api = new InMemoryOrganisationApi();
  });

  it('updates the profile but keeps the tenant code', async () => {
    const before = await api.profile();
    const after = await api.updateProfile({ ...before, legalName: 'Demo Health Trust' });
    expect(after).toMatchObject({ code: before.code, legalName: 'Demo Health Trust' });
  });

  it('refuses an invalid profile', async () => {
    const before = await api.profile();
    await expect(api.updateProfile({ ...before, billingGstin: 'BAD' })).rejects.toMatchObject({
      code: 'invalid',
      fields: { billingGstin: 'Enter a 15-character GSTIN, e.g. 00AAAAA0000A1Z0' },
    });
  });

  it('adds a facility with an upper-case code and the tenant time zone by default', async () => {
    const added = await api.addFacility(clinic);
    expect(added).toMatchObject({ code: 'EAST-CLINIC', timezone: 'Asia/Kolkata', active: true });
    expect((await api.facilities()).map((f) => f.code)).toContain('EAST-CLINIC');
  });

  it('BR-TEN-01: refuses a duplicate facility code in the tenant', async () => {
    await expect(api.addFacility({ ...clinic, code: 'main' })).rejects.toEqual(
      new OrganisationError('duplicate-code'),
    );
  });

  it('BR-TEN-01: editing a facility never changes its code', async () => {
    const [main] = await api.facilities();
    const edited = await api.updateFacility(main.id, { ...main, code: 'OTHER', name: 'Main' });
    expect(edited).toMatchObject({ code: main.code, name: 'Main' });
  });

  it('BR-TEN-02: deactivates with an effective date and keeps the facility listed', async () => {
    api.now = () => new Date('2027-01-01T06:00:00Z');
    const [, city] = await api.facilities();
    await api.deactivateFacility(city.id, '2027-01-01');
    const listed = (await api.facilities()).find((f) => f.id === city.id);
    expect(listed).toMatchObject({ active: false, inactiveFrom: '2027-01-01' });
  });

  it('BR-TEN-02: a future effective date keeps the facility active until that local date', async () => {
    const [, city] = await api.facilities();
    api.now = () => new Date('2026-12-31T12:00:00Z'); // 17:30 on 31 Dec in Asia/Kolkata
    const scheduled = await api.deactivateFacility(city.id, '2027-01-01');
    expect(scheduled).toMatchObject({ active: true, inactiveFrom: '2027-01-01' });
    expect((await api.facilities())[1]).toMatchObject({ active: true });

    api.now = () => new Date('2026-12-31T19:00:00Z'); // 00:30 on 1 Jan in Asia/Kolkata
    expect((await api.facilities())[1]).toMatchObject({
      active: false,
      inactiveFrom: '2027-01-01',
    });
  });

  it.each(['', '   ', '2027-02-30', '01-01-2027'])(
    'BR-TEN-02: rejects effective date %j and leaves the facility active',
    async (from) => {
      const [, city] = await api.facilities();
      await expect(api.deactivateFacility(city.id, from)).rejects.toMatchObject({
        code: 'invalid',
      });
      const listed = (await api.facilities()).find((f) => f.id === city.id);
      expect(listed).toMatchObject({ active: true, inactiveFrom: null });
    },
  );

  it('reports an unknown facility', async () => {
    await expect(api.deactivateFacility('missing', '2027-01-01')).rejects.toEqual(
      new OrganisationError('not-found'),
    );
  });

  it('keeps data per adapter instance (one tenant per session)', async () => {
    await api.addFacility(clinic);
    const other = new InMemoryOrganisationApi();
    expect((await other.facilities()).map((f) => f.code)).not.toContain('EAST-CLINIC');
  });
});
