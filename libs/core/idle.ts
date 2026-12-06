/** Idle sign-out and local drafts for shared terminals (BR-SHL-02, TC-SHL-04). */

export interface IdleSetting {
  /** Device is a shared terminal (front desk, ward station). */
  sharedTerminal: boolean;
  /** `cfg:session.idle_minutes` once the settings API exists (CORE-031). */
  configured?: number;
}

/** Minutes of inactivity before sign-out: configured value, else 15 shared / 60 personal. */
export function idleMinutes(setting: IdleSetting): number {
  const configured = setting.configured;
  if (configured !== undefined && Number.isFinite(configured) && configured > 0) {
    return configured;
  }
  return setting.sharedTerminal ? 15 : 60;
}

export interface IdleTimerOptions {
  minutes: number;
  /** Seconds before the timeout at which the warning shows. */
  warnSeconds: number;
  onWarn: () => void;
  onTimeout: () => void;
}

/** Countdown restarted by user activity; warns before it signs the user out. */
export class IdleTimer {
  private warnHandle: ReturnType<typeof setTimeout> | null = null;
  private timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  constructor(private readonly options: IdleTimerOptions) {}

  start(): void {
    this.running = true;
    this.schedule();
  }

  /** Pointer, key or scroll activity, or "Stay signed in". */
  activity(): void {
    if (this.running) this.schedule();
  }

  stop(): void {
    this.running = false;
    this.clear();
  }

  private schedule(): void {
    this.clear();
    const total = this.options.minutes * 60_000;
    const warnAt = Math.max(0, total - this.options.warnSeconds * 1000);
    this.warnHandle = setTimeout(() => this.options.onWarn(), warnAt);
    this.timeoutHandle = setTimeout(() => {
      this.stop();
      this.options.onTimeout();
    }, total);
  }

  private clear(): void {
    if (this.warnHandle !== null) clearTimeout(this.warnHandle);
    if (this.timeoutHandle !== null) clearTimeout(this.timeoutHandle);
    this.warnHandle = null;
    this.timeoutHandle = null;
  }
}

/** Form values by form key. Values only: never tokens or session data. */
export type Drafts = Record<string, unknown>;

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Drafts kept on this device per user and facility, restored once after sign-in. */
export class DraftStore {
  constructor(private readonly storage: DraftStorage) {}

  save(userId: string, facilityId: string, drafts: Drafts): void {
    if (Object.keys(drafts).length === 0) return;
    try {
      this.storage.setItem(this.key(userId, facilityId), JSON.stringify(drafts));
    } catch {
      // Storage can be full or blocked; sign-out still proceeds.
    }
  }

  /** Returns the draft and removes it, so it is offered once. */
  take(userId: string, facilityId: string): Drafts | null {
    const key = this.key(userId, facilityId);
    try {
      const raw = this.storage.getItem(key);
      if (raw === null) return null;
      this.storage.removeItem(key);
      const parsed: unknown = JSON.parse(raw);
      return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Drafts)
        : null;
    } catch {
      return null;
    }
  }

  discard(userId: string, facilityId: string): void {
    try {
      this.storage.removeItem(this.key(userId, facilityId));
    } catch {
      // Nothing to discard when storage is unavailable.
    }
  }

  private key(userId: string, facilityId: string): string {
    return `arkaa.draft.${userId}.${facilityId}`;
  }
}
