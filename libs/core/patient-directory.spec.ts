import { describe, expect, it } from 'vitest';
import {
  abhaDigits,
  InMemoryPatientDirectory,
  PatientDirectoryError,
  type PatientRegistration,
} from './patient-directory';

const now = new Date(2026, 11, 23, 10, 0);

const input = (over: Partial<PatientRegistration> = {}): PatientRegistration => ({
  firstName: 'Kavya',
  lastName: 'Rao',
  gender: 'FEMALE',
  dateOfBirth: '1994-05-10',
  ageYears: null,
  primaryMobile: '9876543210',
  email: null,
  bloodGroup: null,
  ...over,
});

describe('InMemoryPatientDirectory (WEB-007, until CORE-019 merges)', () => {
  it('lists synthetic patients and never returns restricted records', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const list = await dir.list();
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((p) => !p.restricted)).toBe(true);
  });

  it('registers a patient with the next UHID, active, dated now', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const before = await dir.list();
    const created = await dir.register(input());
    expect(Number(created.uhid)).toBe(Math.max(...before.map((p) => Number(p.uhid))) + 1);
    expect(created).toMatchObject({ firstName: 'Kavya', active: true, restricted: false });
    expect(created.registeredAt).toBe(now.toISOString());
    expect((await dir.list()).map((p) => p.id)).toContain(created.id);
  });

  it('requires a first name, a 10-digit mobile and a date of birth or age', async () => {
    const dir = new InMemoryPatientDirectory(now);
    await expect(dir.register(input({ firstName: ' ' }))).rejects.toMatchObject({
      code: 'first-name-required',
    });
    await expect(dir.register(input({ primaryMobile: '98765' }))).rejects.toMatchObject({
      code: 'mobile-invalid',
    });
    await expect(dir.register(input({ dateOfBirth: null, ageYears: null }))).rejects.toBeInstanceOf(
      PatientDirectoryError,
    );
    await expect(dir.register(input({ dateOfBirth: '2027-01-01' }))).rejects.toMatchObject({
      code: 'date-of-birth-future',
    });
  });

  it('refuses a likely duplicate: same mobile and same first name', async () => {
    const dir = new InMemoryPatientDirectory(now);
    await dir.register(input());
    await expect(dir.register(input({ lastName: 'R' }))).rejects.toMatchObject({
      code: 'possible-duplicate',
    });
    await expect(dir.register(input({ firstName: 'Anil' }))).resolves.toBeTruthy();
  });

  it('names the existing patient in the duplicate notice and registers only when confirmed', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const again = input({ firstName: 'imran', primaryMobile: '9900000043' });
    const error = await dir.register(again).catch((e: PatientDirectoryError) => e);
    expect(error).toBeInstanceOf(PatientDirectoryError);
    expect((error as PatientDirectoryError).existing?.uhid).toBe('100322');
    const created = await dir.register({ ...again, allowDuplicate: true });
    expect(created.uhid).not.toBe('100322');
    expect('allowDuplicate' in created).toBe(false);
  });

  it('never reveals that a restricted record exists: no duplicate notice for it', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const created = await dir.register(
      input({ firstName: 'Restricted', primaryMobile: '9000000000' }),
    );
    expect(created).toMatchObject({ firstName: 'Restricted', restricted: false });
  });

  it('finds a patient by id, but not a restricted one', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const [first] = await dir.list();
    expect((await dir.get(first.id))?.uhid).toBe(first.uhid);
    expect(await dir.get('p-restricted')).toBeNull();
  });

  it('keeps the emergency and allergy flags of a new patient', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const created = await dir.register(input({ emergency: true, allergies: 'Penicillin' }));
    expect(created).toMatchObject({ emergency: true, allergy: true, restricted: false });
    expect((await dir.list()).map((p) => p.uhid)).toContain(created.uhid);
  });

  it('restricts a VIP or medico-legal patient: never listed, not opened from the list', async () => {
    const evidence = { photoAttached: true, medicoLegalDocumentAttached: true };
    for (const flag of [{ vip: true }, { medicoLegal: true, ...evidence }]) {
      const dir = new InMemoryPatientDirectory(now);
      const created = await dir.register(input(flag));
      expect(created.restricted).toBe(true);
      expect((await dir.list()).map((p) => p.uhid)).not.toContain(created.uhid);
      expect(await dir.get(created.id)).toBeNull();
    }
  });

  it('reads the registration fee of the facility from billing settings', async () => {
    expect(await new InMemoryPatientDirectory(now).registrationFee()).toBe(200);
  });

  it('refuses a medico-legal registration without the photo and the medico-legal document', async () => {
    const dir = new InMemoryPatientDirectory(now);
    await expect(dir.register(input({ medicoLegal: true }))).rejects.toMatchObject({
      code: 'medico-legal-evidence-required',
    });
    await expect(
      dir.register(input({ medicoLegal: true, photoAttached: true })),
    ).rejects.toMatchObject({ code: 'medico-legal-evidence-required' });
    await expect(
      dir.register(
        input({ medicoLegal: true, photoAttached: true, medicoLegalDocumentAttached: true }),
      ),
    ).resolves.toMatchObject({ restricted: true });
  });

  it('checks an import file against listable records only, never revealing restricted ones', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const text = [
      'First name,Gender,Primary mobile,Age',
      'Restricted,Other,9000000000,50',
      'Kavya,Female,9876543210,30',
    ].join('\n');
    const preview = await dir.previewImport(text, 'legacy.csv');
    expect(preview).toMatchObject({ fileName: 'legacy.csv', duplicates: 0 });
    expect(preview.ready.map((r) => r.firstName)).toEqual(['Restricted', 'Kavya']);
  });

  it('imports ready rows, checks duplicates again and records the file and counts', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const text =
      'First name,Gender,Primary mobile,Age\nKavya,Female,9876543210,30\nOm,Male,9876500001,40';
    const preview = await dir.previewImport(text, 'legacy.csv');
    await dir.register(input());
    const result = await dir.importPatients(preview);
    expect(result).toEqual({ imported: 1, skipped: 1 });
    const om = (await dir.list()).find((p) => p.firstName === 'Om');
    expect(om).toMatchObject({ active: true, restricted: false, emergency: false });
    expect(dir.imports).toEqual([{ fileName: 'legacy.csv', imported: 1, at: now.toISOString() }]);
  });

  it('finds a patient beyond the first pages by UHID, mobile or name (WEB-030)', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const all = await dir.list();
    const last = all[all.length - 1]!;
    const first = await dir.search({}, null, 1);
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).toBe('1');
    expect((await dir.search({ text: last.uhid, searchType: 'UHID' }, null, 1)).items[0]?.id).toBe(
      last.id,
    );
    const byMobile = await dir.search({ text: last.primaryMobile, searchType: 'MOBILE' });
    expect(byMobile.items.map((p) => p.id)).toContain(last.id);
    const byName = await dir.search({ text: last.firstName.toUpperCase() });
    expect(byName.items.map((p) => p.id)).toContain(last.id);
    let cursor: string | null = null;
    const seen: string[] = [];
    do {
      const page = await dir.search({}, cursor, 1);
      seen.push(...page.items.map((p) => p.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(all.map((p) => p.id));
  });

  it('finds a patient by the full ABHA number with or without dashes, never listing it (PAT-102)', async () => {
    const dir = new InMemoryPatientDirectory(now);
    for (const text of ['91-1234-5678-9012', '91123456789012', ' 91 1234 5678 9012 ']) {
      const page = await dir.search({ text, searchType: 'ABHA_NUMBER' });
      expect(page.items.map((p) => p.uhid)).toEqual(['100322']);
      expect(JSON.stringify(page.items)).not.toContain('5678');
    }
    expect(
      (await dir.search({ text: '91-1234-5678-901', searchType: 'ABHA_NUMBER' })).items,
    ).toEqual([]);
    expect((await dir.search({ text: '1234', searchType: 'ABHA_NUMBER' })).items).toEqual([]);
    expect((await dir.search({ text: '', searchType: 'ABHA_NUMBER' })).items).toEqual([]);
  });

  it('reads an ABHA number only as 14 digits, dashes and spaces ignored (AC-PAT1-09)', () => {
    expect(abhaDigits('91-1234-5678-9012')).toBe('91123456789012');
    expect(abhaDigits('9112 3456 7890 12')).toBe('91123456789012');
    expect(abhaDigits('9112345678901')).toBeNull();
    expect(abhaDigits('911234567890123')).toBeNull();
    expect(abhaDigits('91-1234-5678-90AB')).toBeNull();
  });

  it('filters by status and registration dates and never returns restricted records', async () => {
    const dir = new InMemoryPatientDirectory(now);
    const inactive = await dir.search({ status: 'INACTIVE' }, null, 100);
    expect(inactive.items.every((p) => !p.active)).toBe(true);
    const active = await dir.search({ status: 'ACTIVE' }, null, 100);
    expect(active.items.every((p) => p.active && !p.restricted)).toBe(true);
    const since = new Date(now.getTime() - 86_400_000).toISOString();
    const recent = await dir.search({ from: since }, null, 100);
    expect(recent.items.every((p) => p.registeredAt >= since)).toBe(true);
    const before = await dir.search({ to: since }, null, 100);
    expect(before.items.every((p) => p.registeredAt < since)).toBe(true);
    expect((await dir.search({ text: 'p-restricted' })).items).toEqual([]);
  });
});
