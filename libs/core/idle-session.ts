import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { DraftStore, type Drafts, IdleTimer, idleMinutes, type IdleSetting } from './idle';
import { ShellSession } from './shell-session';

/** Shared terminal unless the device says otherwise: the shorter timeout is the safe default. */
export const IDLE_SETTING = new InjectionToken<IdleSetting>('Arkaa idle setting', {
  factory: () => ({ sharedTerminal: true }),
});

export const DRAFT_STORAGE = new InjectionToken<
  Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
>('Arkaa draft storage', {
  factory: () => {
    try {
      return localStorage;
    } catch {
      return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    }
  },
});

/** BR-SHL-02: signs out after inactivity and keeps open forms as local drafts. */
@Injectable({ providedIn: 'root' })
export class IdleSession {
  private readonly session = inject(ShellSession);
  private readonly drafts = new DraftStore(inject(DRAFT_STORAGE));
  private readonly setting = inject(IDLE_SETTING);
  private readonly forms = new Map<string, () => unknown>();
  private timer: IdleTimer | null = null;

  /** True while the "you will be signed out" warning should show. */
  readonly warning = signal(false);
  /** Drafts from the previous session, until a form claims them or the user discards them. */
  readonly restored = signal<Drafts | null>(null);

  /** Call once the user and facility are known. */
  start(): void {
    const owner = this.owner();
    if (!owner) return;
    this.restored.set(this.drafts.take(owner.userId, owner.facilityId));
    this.timer?.stop();
    this.timer = new IdleTimer({
      minutes: idleMinutes(this.setting),
      warnSeconds: 60,
      onWarn: () => this.warning.set(true),
      onTimeout: () => this.timeout(),
    });
    this.timer.start();
  }

  /** Pointer, key and scroll activity, and the "Stay signed in" button. */
  activity(): void {
    this.warning.set(false);
    this.timer?.activity();
  }

  /** An open form registers how to read its values; the returned function unregisters it. */
  register(key: string, values: () => unknown): () => void {
    this.forms.set(key, values);
    return () => this.forms.delete(key);
  }

  /** A form takes its restored values once. */
  claim(key: string): unknown {
    const drafts = this.restored();
    if (!drafts || !(key in drafts)) return undefined;
    const { [key]: value, ...rest } = drafts;
    this.restored.set(Object.keys(rest).length ? rest : null);
    return value;
  }

  discard(): void {
    this.restored.set(null);
  }

  stop(): void {
    this.timer?.stop();
    this.timer = null;
    this.warning.set(false);
  }

  /** Sign-out is unconditional: a failing form reader or storage only loses that draft. */
  private timeout(): void {
    try {
      this.saveDrafts();
    } finally {
      this.stop();
      this.session.signOut();
    }
  }

  private saveDrafts(): void {
    const owner = this.owner();
    if (!owner) return;
    const values: Drafts = {};
    this.forms.forEach((read, key) => {
      try {
        values[key] = read();
      } catch {
        // Keep the other forms' drafts.
      }
    });
    try {
      this.drafts.save(owner.userId, owner.facilityId, values);
    } catch {
      // Storage full or blocked: sign out without drafts.
    }
  }

  private owner(): { userId: string; facilityId: string } | null {
    const userId = this.session.user()?.userId;
    const facilityId = this.session.facilities.current()?.id;
    return userId && facilityId ? { userId, facilityId } : null;
  }
}
