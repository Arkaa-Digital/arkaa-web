import { DestroyRef, type WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { type AbstractControl, TouchedChangeEvent } from '@angular/forms';
import { filter } from 'rxjs';

/**
 * Keeps a field's own `touched` signal in step with the form control it is bound to, so
 * `markAllAsTouched()` on Save shows the field's message and `reset()` hides it again.
 * Call from `validate(control)`: validators receive the bound control without a DI cycle.
 */
export class TouchedFollower {
  private bound: AbstractControl | null = null;

  constructor(
    private readonly touched: WritableSignal<boolean>,
    private readonly destroyRef: DestroyRef,
  ) {}

  follow(control: AbstractControl): void {
    if (this.bound === control) return;
    this.bound = control;
    if (control.touched) this.touched.set(true);
    control.events
      .pipe(
        filter((event): event is TouchedChangeEvent => event instanceof TouchedChangeEvent),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => this.touched.set(event.touched));
  }
}
