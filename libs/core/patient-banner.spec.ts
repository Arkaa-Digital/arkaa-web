import { ChangeDetectionStrategy, Component } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { PatientBannerSlot } from './patient-banner';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'arkaa-test-banner',
  template: '',
})
class TestBanner {}

describe('PatientBannerSlot', () => {
  it('holds the banner a module shows until it is cleared', () => {
    const slot = new PatientBannerSlot();
    slot.show(TestBanner, { patientId: 'p-1' });
    expect(slot.component()).toBe(TestBanner);
    expect(slot.inputs()).toEqual({ patientId: 'p-1' });
    slot.clear();
    expect(slot.component()).toBeNull();
  });
});
