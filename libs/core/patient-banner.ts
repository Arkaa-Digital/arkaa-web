import { Injectable, signal, type Type } from '@angular/core';

/** Slot at the top of patient screens. A module sets its banner; the shell renders it. */
@Injectable({ providedIn: 'root' })
export class PatientBannerSlot {
  readonly component = signal<Type<unknown> | null>(null);
  readonly inputs = signal<Record<string, unknown>>({});

  show(component: Type<unknown>, inputs: Record<string, unknown> = {}): void {
    this.component.set(component);
    this.inputs.set(inputs);
  }

  clear(): void {
    this.component.set(null);
    this.inputs.set({});
  }
}
