import { computed, signal } from '@angular/core';

export interface Facility {
  id: string;
  name: string;
}

type FacilityStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Active facility. The last choice is remembered per user on this device (SHL sign-in step 3). */
export class FacilityStore {
  private readonly facilities = signal<readonly Facility[]>([]);
  private readonly selectedId = signal<string | null>(null);
  private userId = '';

  readonly available = this.facilities.asReadonly();
  readonly current = computed(
    () => this.facilities().find((facility) => facility.id === this.selectedId()) ?? null,
  );

  constructor(private readonly storage: FacilityStorage) {}

  load(userId: string, facilities: readonly Facility[]): void {
    this.userId = userId;
    this.facilities.set(facilities);
    const remembered = this.read();
    const known = facilities.some((facility) => facility.id === remembered);
    this.selectedId.set(
      known ? remembered : facilities.length === 1 ? (facilities[0]?.id ?? null) : null,
    );
  }

  select(facilityId: string): void {
    if (!this.facilities().some((facility) => facility.id === facilityId)) {
      throw new Error('Facility is not available to this user');
    }
    this.selectedId.set(facilityId);
    try {
      this.storage.setItem(this.key(), facilityId);
    } catch {
      // Storage can be unavailable (private mode); the choice still applies to this session.
    }
  }

  private read(): string | null {
    try {
      return this.storage.getItem(this.key());
    } catch {
      return null;
    }
  }

  private key(): string {
    return `arkaa.facility.${this.userId}`;
  }
}
