import { describe, expect, it } from 'vitest';
import {
  InMemoryOrganisationStructureApi,
  OrganisationStructureError,
  validateDepartment,
} from './organisation-structure';

const MAIN = '0190a000-0000-7000-8000-000000000001';
const CITY = '0190a000-0000-7000-8000-000000000002';

const department = {
  code: 'cardio',
  name: ' Cardiology ',
  type: 'CLINICAL' as const,
  specialty: 'CARDIOLOGY',
  costCentreId: null,
};

async function rejects(action: Promise<unknown>, code: string, field?: string) {
  const error = await action.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(OrganisationStructureError);
  expect((error as OrganisationStructureError).code).toBe(code);
  if (field) expect((error as OrganisationStructureError).fields[field]).toBeTruthy();
}

describe('TEN-S03 department rules', () => {
  it('requires a code of letters, digits and hyphens and a name', () => {
    expect(validateDepartment(department)).toEqual({});
    expect(validateDepartment({ ...department, code: 'a b', name: ' ' })).toEqual({
      code: expect.any(String),
      name: expect.any(String),
    });
    expect(validateDepartment({ ...department, code: 'X'.repeat(21) })).toHaveProperty('code');
  });
});

describe('InMemoryOrganisationStructureApi: departments and cost centres', () => {
  it('lists synthetic departments and cost centres per facility', async () => {
    const api = new InMemoryOrganisationStructureApi();
    expect((await api.departments(MAIN)).map((d) => d.code)).toEqual(['GEN-MED']);
    expect((await api.costCentres(CITY)).map((c) => c.code)).toEqual(['CC-200']);
    expect(await api.departments('unknown')).toEqual([]);
    expect(await api.costCentres('unknown')).toEqual([]);
  });

  it('adds a department with an upper-case code unique per facility, unchanged by edits', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const added = await api.addDepartment(MAIN, department);
    expect(added).toMatchObject({ code: 'CARDIO', name: 'Cardiology', active: true });
    await rejects(api.addDepartment(MAIN, { ...department, code: 'Cardio' }), 'duplicate-code');
    expect((await api.addDepartment(CITY, department)).code).toBe('CARDIO');

    const edited = await api.updateDepartment(added.id, {
      ...department,
      code: 'X',
      name: 'Heart',
      type: 'DIAGNOSTIC',
      specialty: '',
    });
    expect(edited).toMatchObject({
      code: 'CARDIO',
      name: 'Heart',
      type: 'DIAGNOSTIC',
      specialty: null,
    });
    expect((await api.departments(MAIN)).find((d) => d.id === added.id)?.name).toBe('Heart');
  });

  it('rejects invalid input, unknown departments and a cost centre of another facility', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const [cityCentre] = await api.costCentres(CITY);
    const [mainCentre] = await api.costCentres(MAIN);
    await rejects(api.addDepartment(MAIN, { ...department, code: '' }), 'invalid', 'code');
    await rejects(
      api.addDepartment(MAIN, { ...department, costCentreId: cityCentre!.id }),
      'invalid',
      'costCentreId',
    );
    expect(
      (await api.addDepartment(MAIN, { ...department, costCentreId: mainCentre!.id })).costCentreId,
    ).toBe(mainCentre!.id);
    await rejects(api.updateDepartment('missing', department), 'not-found');
  });

  it('rejects an unknown facility with or without a cost centre', async () => {
    const api = new InMemoryOrganisationStructureApi();
    const [mainCentre] = await api.costCentres(MAIN);
    const unknown = '0190a000-0000-7000-8000-0000000000ff';
    await rejects(api.addDepartment(unknown, department), 'not-found');
    await rejects(
      api.addDepartment(unknown, { ...department, costCentreId: mainCentre!.id }),
      'not-found',
    );
    expect(await api.departments(unknown)).toEqual([]);
  });

  it('returns copies and keeps data separate per adapter instance', async () => {
    const one = new InMemoryOrganisationStructureApi();
    const [listed] = await one.departments(MAIN);
    listed!.name = 'Changed outside';
    expect((await one.departments(MAIN))[0]!.name).toBe('General Medicine');
    await one.addDepartment(MAIN, department);
    const other = new InMemoryOrganisationStructureApi();
    expect((await other.departments(MAIN)).map((d) => d.code)).not.toContain('CARDIO');
  });
});
