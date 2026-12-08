import { type FieldErrors, OrganisationStructureError } from '@arkaa/core';

/** Turns an adapter failure into field errors or one message for the drawer. */
export function structureErrors(e: unknown): { fields: FieldErrors; message: string } {
  if (!(e instanceof OrganisationStructureError)) {
    return { fields: {}, message: 'Could not save; try again' };
  }
  if (e.code === 'duplicate-code') {
    return { fields: {}, message: 'This code is already used in the facility' };
  }
  if (e.code === 'not-allowed') return { fields: {}, message: 'This change is not allowed' };
  if (e.code === 'not-found') return { fields: {}, message: 'The record no longer exists' };
  return { fields: e.fields, message: 'Check the highlighted fields' };
}
